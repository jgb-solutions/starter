import type { Locale } from './locales'

/**
 * The privacy page's "Accounts" section in each language, added by add-admin.ts. Kept apart from
 * the accounts catalogs (messages/accounts/) because the privacy page doesn't load them.
 */
export const ACCOUNTS_PRIVACY: Record<Locale, { heading: string; text: string }> = {
  en: {
    heading: 'Accounts',
    text: 'If you create an account, we store your username, your email address if you give one, and a hash of your password (never the password itself), and, for each passkey you add, its public key (your device keeps the private key; we never see your face or fingerprint). If you sign in with Google, we also keep the name, email address and picture Google shares, and your Google account’s ID. To keep accounts safe, we also keep the browser and IP address of each signed-in session, and, for a short time, count sign-in and sign-up tries by IP address and account name. We send no emails. Ask us to delete your account at any time.',
  },
  fr: {
    heading: 'Comptes',
    text: 'Si vous créez un compte, nous conservons votre nom d’utilisateur, votre adresse e-mail si vous en donnez une, et une empreinte (hash) de votre mot de passe (jamais le mot de passe lui-même) et, pour chaque clé d’accès que vous ajoutez, sa clé publique (votre appareil garde la clé privée ; nous ne voyons jamais votre visage ni votre empreinte digitale). Si vous vous connectez avec Google, nous conservons aussi le nom, l’adresse e-mail et la photo que Google partage, ainsi que l’identifiant de votre compte Google. Pour protéger les comptes, nous conservons aussi le navigateur et l’adresse IP de chaque session ouverte, et, pendant une courte durée, nous comptons les tentatives de connexion et d’inscription par adresse IP et par nom de compte. Nous n’envoyons aucun e-mail. Vous pouvez nous demander de supprimer votre compte à tout moment.',
  },
  es: {
    heading: 'Cuentas',
    text: 'Si creas una cuenta, guardamos tu nombre de usuario, tu correo electrónico si das uno, y un hash de tu contraseña (nunca la contraseña en sí) y, por cada llave de acceso que añadas, su clave pública (tu dispositivo conserva la clave privada; nunca vemos tu rostro ni tu huella digital). Si inicias sesión con Google, también guardamos el nombre, el correo electrónico y la foto que Google comparte, y el ID de tu cuenta de Google. Para mantener las cuentas seguras, también guardamos el navegador y la dirección IP de cada sesión iniciada, y, durante un breve periodo, contamos los intentos de inicio de sesión y de registro por dirección IP y nombre de cuenta. No enviamos correos electrónicos. Puedes pedirnos que eliminemos tu cuenta en cualquier momento.',
  },
}
