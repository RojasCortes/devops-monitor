const en = {
  badRequest: 'The request is not valid.',
  unauthorized: 'Sign in to continue.',
  forbidden: 'You do not have permission to do this.',
  notFound: 'Not found.',
  tooManyRequests: 'Too many requests. Wait a few minutes and try again.',
  internalError: 'Something went wrong. Try again in a moment.',

  invalid: 'This value is not valid',
  required: 'This field is required',
  tooLong: 'Use {0} characters or fewer',
  invalidEmail: 'Enter a valid email',
  passwordLength: 'Use between {0} and {1} characters',

  badCredentials: 'Incorrect email or password.',
  tooManyAttempts: 'Too many attempts. Wait {0} minutes and try again.',
  emailTaken: 'There is already an account with this email',
  demoAccounts: 'Accounts cannot be created or changed in the demo.',
  ownAccount: 'You cannot change your own access.',
  userNotFound: 'This account does not exist.',

  serviceNotFound: 'This service does not exist.',
  serviceNameTaken: 'There is already a service with this name',
  invalidUrl: 'Enter an address such as https://example.com/health or tcp://db.example.com:5432',
  urlCredentials: 'Do not include a user or password in the address',
  invalidRepository: 'Write it as owner/name',
  between: 'Use a value between {0} and {1}',
  timeoutTooLong: 'The timeout must be shorter than the interval',
  servicePaused: 'This service is paused. Resume it to check it.',
  demoServices: 'The demo accepts up to {0} services. Delete one to add another.',
  incidentNotFound: 'This incident does not exist.',
  channelNotFound: 'This channel does not exist.',
  slackUrl: 'It must start with https://hooks.slack.com/',
  discordUrl: 'It must start with https://discord.com/api/webhooks/',
  demoChannels: 'The demo does not send alerts, so its channels cannot be changed.',
}

export type MessageKey = keyof typeof en

const es: Record<MessageKey, string> = {
  badRequest: 'La solicitud no es válida.',
  unauthorized: 'Inicia sesión para continuar.',
  forbidden: 'No tienes permiso para hacer esto.',
  notFound: 'No encontrado.',
  tooManyRequests: 'Demasiadas solicitudes. Espera unos minutos y vuelve a intentarlo.',
  internalError: 'Algo salió mal. Inténtalo de nuevo en un momento.',

  invalid: 'Este valor no es válido',
  required: 'Este campo es obligatorio',
  tooLong: 'Usa {0} caracteres o menos',
  invalidEmail: 'Escribe un correo válido',
  passwordLength: 'Usa entre {0} y {1} caracteres',

  badCredentials: 'Correo o contraseña incorrectos.',
  tooManyAttempts: 'Demasiados intentos. Espera {0} minutos y vuelve a intentarlo.',
  emailTaken: 'Ya existe una cuenta con este correo',
  demoAccounts: 'Las cuentas no se pueden crear ni cambiar en la demo.',
  ownAccount: 'No puedes cambiar tu propio acceso.',
  userNotFound: 'Esta cuenta no existe.',

  serviceNotFound: 'Este servicio no existe.',
  serviceNameTaken: 'Ya hay un servicio con este nombre',
  invalidUrl: 'Escribe una dirección como https://example.com/health o tcp://db.example.com:5432',
  urlCredentials: 'No incluyas usuario ni contraseña en la dirección',
  invalidRepository: 'Escríbelo como propietario/nombre',
  between: 'Usa un valor entre {0} y {1}',
  timeoutTooLong: 'El tiempo de espera debe ser menor que el intervalo',
  servicePaused: 'Este servicio está en pausa. Reanúdalo para comprobarlo.',
  demoServices: 'La demo admite hasta {0} servicios. Elimina uno para añadir otro.',
  incidentNotFound: 'Este incidente no existe.',
  channelNotFound: 'Este canal no existe.',
  slackUrl: 'Debe empezar por https://hooks.slack.com/',
  discordUrl: 'Debe empezar por https://discord.com/api/webhooks/',
  demoChannels: 'La demo no envía avisos, así que sus canales no se pueden cambiar.',
}

const messages = { en, es }
export type Language = keyof typeof messages

/** A message to translate, with the values for its placeholders. */
export type Message = readonly [key: MessageKey, ...values: (string | number)[]]

export function translate([key, ...values]: Message, language: Language) {
  return messages[language][key].replace(/\{(\d)\}/g, (_, index) => String(values[Number(index)]))
}
