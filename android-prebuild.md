# Automating Android Release Signing with expo-signed

After every `npx expo prebuild --clean`, the release signing config in `android/app/build.gradle` gets wiped. The `expo-signed` plugin automates re-adding it.

## Setup

1. Install the plugin:

   ```bash
   npx expo install expo-signed
   ```

2. Add to the `plugins` array in `app.json`:

   ```json
   [
     "expo-signed",
     {
       "store_file": {
         "key": "FLIPSET_UPLOAD_STORE_FILE",
         "value": "release.keystore"
       },
       "key_alias": {
         "key": "FLIPSET_UPLOAD_KEY_ALIAS",
         "value": "flipset"
       },
       "store_password": {
         "key": "FLIPSET_UPLOAD_STORE_PASSWORD",
         "value": ""
       },
       "key_password": {
         "key": "FLIPSET_UPLOAD_KEY_PASSWORD",
         "value": ""
       },
       "keystorePath": "."
     }
   ]
   ```

3. Run prebuild to verify:

   ```bash
   npx expo prebuild --clean
   ```

4. Check `android/app/build.gradle` — you should see a `signingConfigs.release` block referencing the `FLIPSET_UPLOAD_*` property names, and `buildTypes.release` using `signingConfigs.release`.

## How it works

- The `key` fields are Gradle property names that match what's already in `~/.gradle/gradle.properties`
- Gradle automatically loads those properties at build time
- Passwords stay out of `app.json` and git — the `value` fields for passwords are left empty since the real values come from `~/.gradle/gradle.properties`
- The `keystorePath` points to the project root where `release.keystore` lives

## Existing gradle properties

Already configured in `~/.gradle/gradle.properties`:

```properties
FLIPSET_UPLOAD_STORE_FILE=/Users/corychambers/Code/flipset/release.keystore
FLIPSET_UPLOAD_KEY_ALIAS=flipset
FLIPSET_UPLOAD_STORE_PASSWORD=<your_password>
FLIPSET_UPLOAD_KEY_PASSWORD=<your_password>
```
