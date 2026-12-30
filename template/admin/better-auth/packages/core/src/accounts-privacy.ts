import type { Locale } from './locales'

/**
 * The privacy page's "Accounts" section in each language, added by add-admin.ts. Kept apart from
 * the accounts catalogs (messages/accounts/) because the privacy page doesn't load them.
 */
export const ACCOUNTS_PRIVACY: Record<Locale, { heading: string; text: string }> = {
  en: {
    heading: 'Accounts',
    text: 'Optional. We store your username, a protected form of your password, your passkeys, and your email address if you give one. With Google sign-in we receive and store your name, email address, picture and Google account ID, only to sign you in and show your profile. Our administrators can see account names and email addresses. A cookie keeps you signed in. We briefly use your IP address to stop people who guess passwords, and don’t keep it. We send no email. Account data is kept until the account is deleted: email us to ask.',
  },
  fr: {
    heading: 'Comptes',
    text: 'Facultatifs. Nous enregistrons votre nom d’utilisateur, une forme protégée de votre mot de passe, vos clés d’accès, et votre adresse e-mail si vous la donnez. Avec la connexion Google, nous recevons et enregistrons votre nom, votre adresse e-mail, votre photo et l’identifiant de votre compte Google, seulement pour vous connecter et afficher votre profil. Nos administrateurs peuvent voir les noms et les adresses e-mail des comptes. Un cookie vous garde connecté. Nous utilisons brièvement votre adresse IP pour arrêter ceux qui devinent des mots de passe, et ne la gardons pas. Nous n’envoyons aucun e-mail. Les données d’un compte sont gardées jusqu’à sa suppression : écrivez-nous pour la demander.',
  },
  es: {
    heading: 'Cuentas',
    text: 'Opcionales. Guardamos tu nombre de usuario, una forma protegida de tu contraseña, tus llaves de acceso y tu correo si lo das. Si inicias sesión con Google, recibimos y guardamos tu nombre, tu correo, tu foto y el identificador de tu cuenta de Google, solo para iniciar tu sesión y mostrar tu perfil. Nuestros administradores pueden ver los nombres y correos de las cuentas. Una cookie mantiene tu sesión. Usamos brevemente tu dirección IP para frenar a quienes adivinan contraseñas, y no la guardamos. No enviamos correos. Los datos de una cuenta se guardan hasta que se elimina: escríbenos para pedirlo.',
  },
}
