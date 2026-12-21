const KEY = 'devforge-token'

export const getToken = () => localStorage.getItem(KEY)
export const setToken = (token: string) => localStorage.setItem(KEY, token)

export function logout() {
  localStorage.removeItem(KEY)
  window.location.reload()
}
