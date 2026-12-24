# Theme registry

catalog.json defines all colors, display faces, radii and modes. Order determines the picker and the quick cycle. Hồng Diệp (voyage) is the local default. Run npm run themes in frontend to rebuild themes.css, then run the token parity and themeBridge tests. Do not edit generated CSS by hand.

Add localized labels in both settings namespaces, define the banner and verify every surface. Keep wire values in utils/themeBridge.ts compatible with the five server options. A sixth distinct saved theme requires an explicit API decision.
