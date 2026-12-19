package auth

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

func LoadOrCreateAPIToken(dbPath string) ([]byte, error) {
	if envToken := strings.TrimSpace(os.Getenv("ERP_API_TOKEN")); envToken != "" {
		return []byte(envToken), nil
	}

	tokenPath := filepath.Join(filepath.Dir(dbPath), ".api_token")
	data, err := os.ReadFile(tokenPath)
	if err == nil {
		trimmed := strings.TrimSpace(string(data))
		if trimmed != "" {
			return []byte(trimmed), nil
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("read api token: %w", err)
	}

	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return nil, fmt.Errorf("generate api token: %w", err)
	}
	tokenHex := hex.EncodeToString(buf)

	if err := os.MkdirAll(filepath.Dir(tokenPath), 0o755); err != nil {
		return nil, fmt.Errorf("create token dir: %w", err)
	}
	if err := os.WriteFile(tokenPath, []byte(tokenHex+"\n"), 0o600); err != nil {
		return nil, fmt.Errorf("write api token: %w", err)
	}

	return []byte(tokenHex), nil
}
