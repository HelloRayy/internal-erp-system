async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request gagal (${res.status})`)
  }
  return data
}

export function getAuthStatus() {
  return request('/api/v1/auth/status')
}

export function setupAccount(payload) {
  return request('/api/v1/auth/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function login(payload) {
  return request('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function logout() {
  return request('/api/v1/auth/logout', {
    method: 'POST',
  })
}
