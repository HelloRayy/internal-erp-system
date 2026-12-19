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

export function listProjects(status = '') {
  const qs = status ? `?status=${encodeURIComponent(status)}` : ''
  return request(`/api/v1/projects${qs}`)
}

export function createProject(payload) {
  return request('/api/v1/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateProject(id, payload) {
  return request(`/api/v1/projects/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteProject(id) {
  return request(`/api/v1/projects/${id}`, {
    method: 'DELETE',
  })
}

export function getProject(id) {
  return request(`/api/v1/projects/${id}`)
}

export function listSchedules(date) {
  const qs = date ? `?date=${encodeURIComponent(date)}` : ''
  return request(`/api/v1/schedules${qs}`)
}

export function listProjectSchedules(projectId) {
  return request(`/api/v1/schedules?project_id=${encodeURIComponent(projectId)}`)
}

export function createSchedule(payload) {
  return request('/api/v1/schedules', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function patchSchedule(id, payload) {
  return request(`/api/v1/schedules/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteSchedule(id) {
  return request(`/api/v1/schedules/${id}`, {
    method: 'DELETE',
  })
}

export function getActiveSession() {
  return request('/api/v1/sessions/active')
}

export function clockIn(payload) {
  return request('/api/v1/sessions/clock-in', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function clockOut(payload = {}) {
  return request('/api/v1/sessions/clock-out', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getDashboardSummary(range = '7d') {
  return request(`/api/v1/dashboard/summary?range=${encodeURIComponent(range)}`)
}

export function getProjectReport(projectId, from = '', to = '') {
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return request(`/api/v1/reports/projects/${projectId}${qs}`)
}

export function createProjectBonus(projectId, payload) {
  return request(`/api/v1/projects/${projectId}/bonuses`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteProjectBonus(projectId, bonusId) {
  return request(`/api/v1/projects/${projectId}/bonuses/${bonusId}`, {
    method: 'DELETE',
  })
}

export function createProjectExpense(projectId, payload) {
  return request(`/api/v1/projects/${projectId}/expenses`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteProjectExpense(projectId, expenseId) {
  return request(`/api/v1/projects/${projectId}/expenses/${expenseId}`, {
    method: 'DELETE',
  })
}

export function createProjectInvoice(projectId, payload) {
  return request(`/api/v1/projects/${projectId}/invoices`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function patchProjectInvoice(projectId, invoiceId, status) {
  return request(`/api/v1/projects/${projectId}/invoices/${invoiceId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function deleteProjectInvoice(projectId, invoiceId) {
  return request(`/api/v1/projects/${projectId}/invoices/${invoiceId}`, {
    method: 'DELETE',
  })
}
