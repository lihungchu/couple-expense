# Image asset hygiene

- Keep only images used by the application unless the user explicitly requests keeping source assets or alternatives.
- After generating or editing images, remove unused variants, intermediate files, and verification screenshots after inspection.
- Store test screenshots in a temporary directory with automatic cleanup on both success and failure, not in the repository.
- Before deleting an asset, check HTML, CSS, JavaScript, the manifest, and service worker references. Remove obsolete references and update the service worker cache version when needed.
- Delete only verified files within the intended directory. Preserve unrelated user files and do not rewrite Git history.
