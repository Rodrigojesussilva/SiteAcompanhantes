type GoogleIdentityApi = {
  accounts: {
    id: {
      initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void
      renderButton: (element: HTMLElement, options: { theme: string; size: string; width: number; shape: string; logo_alignment: string; text: string }) => void
    }
  }
}

declare global {
  interface Window { google?: GoogleIdentityApi }
}

let initializedClientId = ''
let activeCredentialHandler: ((credential: string) => void) | null = null

export const renderGoogleIdentityButton = (
  element: HTMLElement,
  clientId: string,
  onCredential: (credential: string) => void,
) => {
  const api = window.google
  if (!api) throw new Error('A autenticação Google ainda está carregando.')

  if (initializedClientId !== clientId) {
    activeCredentialHandler = null
    api.accounts.id.initialize({
      client_id: clientId,
      callback: response => activeCredentialHandler?.(response.credential),
    })
    initializedClientId = clientId
  }

  activeCredentialHandler = onCredential
  api.accounts.id.renderButton(element, {
    theme: 'outline', size: 'large', width: Math.min(400, element.clientWidth || 400),
    shape: 'rectangular', logo_alignment: 'left', text: 'continue_with',
  })

  return () => {
    if (activeCredentialHandler === onCredential) activeCredentialHandler = null
    element.replaceChildren()
  }
}
