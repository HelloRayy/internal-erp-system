package auth

import (
	"context"
	"crypto/subtle"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

type contextKey string

const userContextKey contextKey = "auth_user"

type User struct {
	ID        int64     `json:"id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	Role      string    `json:"role"`
	CreatedAt time.Time `json:"created_at"`
}

type Handler struct {
	db       *sql.DB
	secret   []byte
	apiToken []byte
}

func NewHandler(db *sql.DB, secret []byte, apiToken ...[]byte) *Handler {
	var token []byte
	if len(apiToken) > 0 {
		token = apiToken[0]
	}
	return &Handler{db: db, secret: secret, apiToken: token}
}

func (h *Handler) Status(w http.ResponseWriter, r *http.Request) {
	hasUser, err := h.hasAnyUser(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memeriksa status akun"})
		return
	}

	user, ok := h.userFromRequest(r)
	if !ok {
		writeJSON(w, http.StatusOK, map[string]any{
			"has_user":      hasUser,
			"authenticated": false,
		})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"has_user":      hasUser,
		"authenticated": true,
		"user":          user,
	})
}

type setupRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (h *Handler) Setup(w http.ResponseWriter, r *http.Request) {
	hasUser, err := h.hasAnyUser(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memeriksa akun"})
		return
	}
	if hasUser {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "akun awal sudah terdaftar"})
		return
	}

	var req setupRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))
	if req.Name == "" || req.Email == "" || len(req.Password) < 6 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nama, email wajib diisi dan password minimal 6 karakter"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memproses password"})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'employee')`,
		req.Name,
		req.Email,
		string(hash),
	)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "email sudah dipakai atau data tidak valid"})
		return
	}

	id, _ := res.LastInsertId()
	user, err := h.getUserByID(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat data akun"})
		return
	}

	if err := h.setSessionCookie(w, user); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membuat sesi login"})
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{"user": user})
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || req.Password == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "email dan password wajib diisi"})
		return
	}

	var user User
	var passwordHash string
	err := h.db.QueryRowContext(
		r.Context(),
		`SELECT id, name, email, role, password_hash, created_at FROM users WHERE email = ?`,
		email,
	).Scan(&user.ID, &user.Name, &user.Email, &user.Role, &passwordHash, &user.CreatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "email atau password salah"})
			return
		}
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memeriksa login"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password)); err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "email atau password salah"})
		return
	}

	if err := h.setSessionCookie(w, &user); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membuat sesi login"})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"user": user})
}

func (h *Handler) Logout(w http.ResponseWriter, _ *http.Request) {
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
	writeJSON(w, http.StatusOK, map[string]string{"status": "logged_out"})
}

func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	user, ok := UserFromContext(r.Context())
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "belum login"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": user})
}

func (h *Handler) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, ok := h.userFromRequest(r)
		if !ok {
			user, ok = h.userFromAPIToken(r)
		}
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
			return
		}
		ctx := context.WithValue(r.Context(), userContextKey, user)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (h *Handler) userFromAPIToken(r *http.Request) (*User, bool) {
	if len(h.apiToken) == 0 {
		return nil, false
	}

	provided := strings.TrimSpace(r.Header.Get("X-API-Key"))
	if provided == "" {
		authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
		if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
			provided = strings.TrimSpace(authHeader[7:])
		}
	}
	if provided == "" {
		return nil, false
	}
	if subtle.ConstantTimeCompare([]byte(provided), h.apiToken) != 1 {
		return nil, false
	}

	var user User
	err := h.db.QueryRowContext(
		r.Context(),
		`SELECT id, name, email, role, created_at FROM users ORDER BY id ASC LIMIT 1`,
	).Scan(&user.ID, &user.Name, &user.Email, &user.Role, &user.CreatedAt)
	if err != nil {
		return nil, false
	}
	return &user, true
}

func UserFromContext(ctx context.Context) (*User, bool) {
	user, ok := ctx.Value(userContextKey).(*User)
	return user, ok && user != nil
}

func (h *Handler) setSessionCookie(w http.ResponseWriter, user *User) error {
	token, err := GenerateToken(h.secret, user.ID, user.Email, user.Role)
	if err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName,
		Value:    token,
		Path:     "/",
		MaxAge:   int(TokenTTL.Seconds()),
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
	return nil
}

func (h *Handler) userFromRequest(r *http.Request) (*User, bool) {
	cookie, err := r.Cookie(CookieName)
	if err != nil || cookie.Value == "" {
		return nil, false
	}
	claims, err := ParseToken(h.secret, cookie.Value)
	if err != nil {
		return nil, false
	}
	user, err := h.getUserByID(r.Context(), claims.UserID)
	if err != nil {
		return nil, false
	}
	return user, true
}

func (h *Handler) hasAnyUser(ctx context.Context) (bool, error) {
	var count int
	if err := h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM users`).Scan(&count); err != nil {
		return false, err
	}
	return count > 0, nil
}

func (h *Handler) getUserByID(ctx context.Context, id int64) (*User, error) {
	var user User
	err := h.db.QueryRowContext(
		ctx,
		`SELECT id, name, email, role, created_at FROM users WHERE id = ?`,
		id,
	).Scan(&user.ID, &user.Name, &user.Email, &user.Role, &user.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
