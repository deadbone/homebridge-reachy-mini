# Installer le plugin

[Accueil](Accueil.md) · [English](Installation.md)

## Prérequis

- Reachy Mini **Wireless** connecté au réseau local, ou **Lite** branché en USB et alimenté avec son bloc secteur.
- Homebridge `^1.8.0 || ^2.0.0` et Node.js `^22.12.0 || ^24.0.0 || ^26.0.0`. Avec Node.js 26, utilise Homebridge 2.5.0 ou une version ultérieure.
- Un service Reachy Mini qui expose l’état des moteurs, l’occupation du robot et les routes de mouvement. Les raccourcis d’application demandent également la route `/api/apps/start-app/<id>/no-evict`. La page `/docs` du service liste les routes disponibles. [Documentation de l’API Reachy Mini](https://huggingface.co/docs/reachy_mini/en/API/rest-api)
- Le firmware `1.16.0` a été testé sur un Reachy Mini Wireless, y compris pour la vignette et le flux vidéo en direct.

## Depuis Homebridge UI ou npm

Pour installer la version stable, exécute cette commande sur l’hôte Homebridge, puis redémarre Homebridge.

```sh
npm install -g homebridge-reachy-mini@latest
```

Pour essayer une bêta, remplace `@latest` par `@beta`.

## Depuis le code source

Pour installer la version du dépôt, clone le projet et fabrique l’archive npm.

```sh
git clone https://github.com/deadbone/homebridge-reachy-mini.git
cd homebridge-reachy-mini
npm ci
npm pack
```

Installe le fichier `.tgz` sur l’hôte Homebridge avec `npm install -g ./homebridge-reachy-mini-0.1.0.tgz`, en adaptant le nom à l’archive générée. Redémarre Homebridge, puis [ajoute ton robot](Configurer.md).
