# Ubuntu Gaming Mode

<p align="center">
  <a href="docs/assets/ugm-logo.png"><img src="docs/assets/ugm-logo.png" alt="Logotipo de UGM — pingüino gamer cyberpunk" width="280" height="280"></a>
</p>

[English](README.md) | **Español**

**Steam a pantalla completa, con mando y sin dejar Ubuntu.**

Ubuntu Gaming Mode (UGM) es gratuito y de código abierto. Añade a Ubuntu Desktop
una sesión de juego inspirada en SteamOS, con Steam Big Picture y Gamescope.
Juega desde el sofá y vuelve a tu escritorio habitual cuando quieras, sin cambiar
de sistema operativo.

[**↓ Descargar UGM 2.8.7**](https://github.com/N3ruk/Ubuntu-Gaming-Mode/releases/latest) ·
[Guía de instalación](docs/es/instalacion.md) ·
[Documentación](docs/es/README.md)

## Empieza aquí

1. **Comprueba los requisitos:** Ubuntu Desktop 26.04 de 64 bits (amd64), con GNOME/GDM y Steam instalado.
2. **Instala UGM:** descarga el archivo `.deb` y `SHA256SUMS` de la misma versión y sigue la [guía de instalación](docs/es/instalacion.md). Los complementos de Decky son opcionales.
3. **Entra en Gaming Mode:** abre **Volver a Gaming Mode** desde Ubuntu. Para salir, elige **Cambiar al escritorio** en Steam.

## Qué puedes hacer con UGM

- **Jugar desde el sofá.** Cambia entre Gaming Mode y el escritorio; ajusta el volumen HDMI/DisplayPort con el mando en las versiones compatibles de Steam y usa el panel táctil del DualShock 4 como ratón al volver al escritorio.
- **Aprovechar tu pantalla.** HDR y frecuencia de refresco variable (VRR) en equipos compatibles. El despertar por mando Bluetooth y el sombreado de tasa variable (VRS) son opciones adicionales; VRS depende de la GPU y del juego.
- **Controlar Spotify desde Gaming Mode.** El complemento **UGM Spotify** para Decky es independiente de UGM Options. Con Spotify instalado, controla la reproducción, las pistas, el modo aleatorio y el volumen.

### UGM Options · cuatro herramientas en un solo complemento de Decky

| Herramienta | Para qué sirve |
| --- | --- |
| **Sharp Filter** | El filtro **Nitidez** predeterminado usa **SGSR** (Snapdragon Game Super Resolution) en lugar de **AMD FSR**; desde el complemento puedes volver a FSR o usar **NVIDIA NIS**. |
| **Downsampling** | Ajusta la nitidez al reducir una imagen renderizada por encima de la resolución de pantalla, por ejemplo, de 4K a 1440p. Es un filtro propio de UGM para Gamescope, distinto de los filtros de escalado. |
| **Video Output** | Elige en qué pantalla se muestra Gaming Mode sin volver al escritorio. |
| **Non-Steam** | Añade accesos directos a juegos y aplicaciones externos en la biblioteca de Steam, con Proton opcional para ejecutables de Windows. |

---

[Historial de cambios](CHANGELOG_es.md) ·
[Problemas conocidos](docs/es/problemas-conocidos.md) ·
[Desinstalación](docs/es/desinstalacion-y-rollback.md) ·
[Desarrollo](docs/es/desarrollo.md) ·
[Licencia MIT](LICENSE) y [avisos de terceros](THIRD_PARTY_NOTICES_es.md)

Proyecto independiente, no afiliado a Valve ni a Canonical.
