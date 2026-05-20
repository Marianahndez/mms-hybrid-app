# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

Run android build
eas build --platform android --profile production

Run ios build
eas build --platform ios --profile production
eas submit --platform ios

## Cambio de contraseña (Firebase Console)

La app usa **Firebase Authentication** con `reauthenticateWithCredential` + `updatePassword` (ver `services/authChangePassword.ts`). Solo aplica a usuarios que iniciaron sesión con **Correo / contraseña**.

### Pasos en Firebase Console

1. **Habilitar Email/Password**
   - Entra a [Firebase Console](https://console.firebase.google.com) → tu proyecto → **Authentication** → pestaña **Sign-in method**.
   - En **Proveedores**, abre **Correo electrónico/contraseña** (Email/Password).
   - Activa la primera opción (**Correo electrónico/contraseña**) y guarda.  
   - La segunda opción (“Enlace por correo…”) es opcional y no es necesaria para el cambio de contraseña en la app.

2. **Dominios autorizados** (sobre todo en web / enlaces de correo)
   - En **Authentication** → **Settings** → **Authorized domains**, asegúrate de tener `localhost` y los dominios donde despliegas la app si usas flujos por correo.

3. **Política de contraseñas**
   - En el plan estándar, Firebase exige **mínimo 6 caracteres** para la nueva contraseña.  
   - Reglas más estrictas (complejidad, longitud) requieren **Identity Platform** (Google Cloud), no el Auth clásico.

4. **Usuarios que solo usan Google (u otro proveedor)**
   - No tienen proveedor `password` en el mismo usuario: el botón **Cambiar contraseña** mostrará un mensaje indicando que solo aplica a inicio con correo y contraseña.  
   - Para esos usuarios el cambio de acceso se gestiona desde el proveedor (p. ej. cuenta de Google).

5. **Probar en desarrollo**
   - Crea un usuario con correo y contraseña en la app o en Console → **Authentication** → **Users** → **Add user**.
   - En Perfil → **Cambiar contraseña**: contraseña actual correcta y nueva contraseña (≥ 6 caracteres).

Si aparece **“requires-recent-login”** al borrar cuenta u otras operaciones sensibles, el usuario debe volver a iniciar sesión; el flujo de cambio de contraseña ya incluye reautenticación con la contraseña actual.
