# Bundled application fonts

These files are WOFF2 conversions of the complete TrueType fonts in the
[Google Fonts source repository](https://github.com/google/fonts/tree/main/ofl).
They are used through `next/font/local` so production and offline desktop builds
do not fetch font files from the network. The corresponding SIL Open Font License
notices are retained in this directory.

| Files | Upstream directory |
| --- | --- |
| `outfit.woff2` | `ofl/outfit` |
| `poppins-*.woff2` | `ofl/poppins` |
| `fira-code.woff2` | `ofl/firacode` |
| `fraunces*.woff2` | `ofl/fraunces` |
| `jetbrains-mono.woff2` | `ofl/jetbrainsmono` |

The original family names, requested weights, italic Fraunces face, and CSS
variables are defined in `../layout.tsx`.
