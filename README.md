# EduVault

EduVault opens directly to a local file dashboard. No sign-in or Supabase setup is required.

## Run

From this folder:

```powershell
npm install
npm run dev
```

Choose **Add files** or drag files into the page. Files are saved in this browser using IndexedDB and remain available in the same browser profile. The app supports search, file-type filters, downloads, deletion, and the device share sheet where the browser supports sharing files. If the share sheet is unavailable, EduVault downloads the file so you can attach it yourself.

This local version does not upload files to cloud storage or create public share links. Browser data is tied to this device and browser profile; clearing site data removes the vault. Uploads are limited to 50 MB each.
