# Accessoires et automatisations dans Maison

[Accueil](Accueil.md) · [English](Accessories-and-automations.md)

| Accessoire | Action dans Maison |
| --- | --- |
| **Interrupteur de réveil** | Active-le pour demander le mouvement de réveil, désactive-le pour demander la mise en veille. Il reste éteint pendant le mouvement et reprend l’état des moteurs si le service ne confirme pas la mise en veille. |
| **Mode silencieux** | Active l’option par robot dans les réglages du plugin. L’interrupteur coupe le haut-parleur et rétablit le volume précédent si le haut-parleur est toujours coupé à la désactivation. Le service doit exposer l’API de volume. |
| **Caméra** | Active-la par robot. Ajoute l’accessoire séparé dans Maison avec le code affiché dans le journal Homebridge. La vignette et le direct sont disponibles quand Reachy est éveillé. [Configurer la caméra](https://github.com/deadbone/homebridge-reachy-mini/blob/main/README.fr.md#configurer-la-cam%C3%A9ra) |
| **Block Camera** | Éteint par défaut. Allume-le pour arrêter le direct et bloquer les nouvelles vignettes de ce robot. Le choix est conservé après redémarrage. |
| **Raccourci d’animation** | Active-le pour jouer le mouvement choisi si Reachy est éveillé et libre. L’interrupteur revient à l’arrêt après l’envoi de la commande. |
| **Raccourci d’application** | Active-le pour lancer l’application installée si le robot est libre. L’interrupteur revient à l’arrêt après l’envoi de la commande. Pour arrêter l’application, utilise Reachy Mini Control. |

Le plugin vérifie l’occupation du robot et les mouvements en cours avant d’envoyer la commande. La route de lancement d’application conserve les sessions en cours. L’acceptation d’une animation indique que le service l’a mise en file. L’interrupteur de réveil est actualisé à partir de l’état du service.

## Exemples

- **Bonne nuit.** Ajoute l’interrupteur de réveil à la scène « Bonne nuit » avec l’état désactivé. Reachy se met en veille s’il est libre.
- **Accueil.** Crée un raccourci d’animation avec la bibliothèque `emotions` et le mouvement `welcoming1`, puis active-le dans une automatisation d’arrivée. Reachy doit déjà être éveillé au moment de jouer le salut.
- **Conversation à la demande.** Installe l’application de conversation dans Reachy Mini Control. Ajoute un raccourci avec son identifiant exact, nomme-le « Parler à Reachy » et active-le depuis Maison ou une scène Siri.

Le [catalogue officiel des mouvements](https://github.com/pollen-robotics/reachy_mini_homeassistant#move-catalog-reference) donne les identifiants des animations. Pour une application, utilise le champ `name` renvoyé par `GET /api/apps/list-available/installed`. Pour diagnostiquer un refus, consulte le [guide de dépannage](Depannage.md).
