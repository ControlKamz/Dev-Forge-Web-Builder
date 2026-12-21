const KEY = 'devforge-token'

export const getToken = () => localStorage.getItem(KEY)
export const setToken = (token: string) => localStorage.setItem(KEY, token)

export function logout() {
  localStorage.removeItem(KEY)
  window.location.reload()
}

// Held in memory only: never saved, and cleared by a refresh or log out.
let typedPassword = ''
export const rememberPassword = (password: string) => { typedPassword = password }
export const getPassword = () => typedPassword
