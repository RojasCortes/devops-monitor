const KEY = 'monitor.token'

// sessionStorage: the session ends when the tab is closed.
export const getToken = () => sessionStorage.getItem(KEY)
export const saveToken = (token: string) => sessionStorage.setItem(KEY, token)
export const clearToken = () => sessionStorage.removeItem(KEY)
