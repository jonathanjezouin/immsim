# Modèle conceptuel

Une réflexion sur ce que l'application modélise : le héros, le monde autour de lui et ce qui passe de l'un à l'autre. Ce document ne dit pas ce qui est construit. Il part des deux cycles de [NOYAU.md](NOYAU.md) et n'a pas encore été confronté au reste des règles ni au code.

L'image de départ est le *Truman Show* : le joueur est Truman, l'application et l'IA modélisent son monde et le mettent en scène.

## 1. Le héros et les objets

**Un objet est tout ce qui n'est pas le héros** : un vêtement, un lieu, un évènement, un NPC.

Le héros a trois couches :

- **le joueur**, au cœur : il veut, tente et lit ce qui lui revient ;
- **la psyché** : traits, humeur, idées ;
- **le corps**, l'enveloppe.

![Les couches du héros](schemas/heros.png)

- **Sortie** : ce que veut le joueur traverse la psyché, puis le corps, avant d'atteindre un objet. Chaque couche peut le déformer ou l'arrêter.
- **Entrée par le corps** : un choc fait mal, puis la douleur fait paniquer.
- **Entrée par la psyché** : une insulte énerve directement.
- **Boucle interne** : le joueur agit sur sa psyché (« je me raisonne ») ou passe par son corps (« je respire lentement »).
- **Le temps** altère le corps comme les objets : la faim monte, la vaisselle moisit.

Deux moteurs seulement : **le joueur et le temps**. Le reste réagit, tout de suite ou plus tard.

## 2. Les NPC et les chaînes

Un NPC a un corps, une psyché et une boucle interne, mais pas de joueur : sa réponse part de sa psyché.

![Les interactions](schemas/interactions.png)

- Entre deux êtres, la sortie de l'un est l'entrée de l'autre.
- Les NPC agissent aussi entre eux, et un objet peut agir sur un autre.
- Le héros ne perçoit que le corps du NPC : mots, gestes, visage. Le reste se devine.

## 3. La proximité

Elle n'est pas physique : c'est **le nombre d'actions qui séparent d'une interaction**.

![Les trois proximités](schemas/proximite.png)

| Cercle | Accès | Exemple | Niveau de détail |
|---|---|---|---|
| **très proche** | immédiat | le voisin de siège, le groupe WhatsApp | complet, à chaque tour |
| **proche** | au moins une action | les toilettes du couloir, le groupe si le téléphone est éteint | existe, peut être mentionné |
| **éloigné** | plusieurs actions, ou inaccessible | un ami perdu de vue | seule sa pente avance |

- **Elle a deux sens.** Un huissier peut être très proche du héros sans que le héros le sache.
- **Percevoir n'est pas accéder.** On voit la lune sans pouvoir l'atteindre.
- **Le délai n'est pas la distance.** Une réponse lente n'éloigne pas le groupe WhatsApp.
- **Se déplacer redistribue les cercles**, mais certains objets suivent le héros, comme ses chaussures. Un objet peut en porter d'autres : perdre le téléphone éloigne aussi le groupe.

## 4. L'intensité

Tout ce qui est très proche agit en permanence, souvent de façon négligeable. **Seul le plus intense arrive jusqu'au joueur.**

Exemple : un héros sans billet dans un train. L'épaisseur des flèches montre l'intensité.

![Trois moments, trois intensités](schemas/intensite.png)

- L'intensité naît de la rencontre entre l'objet et ce que la psyché contient déjà. Avec un billet, le même contrôleur ne pèse presque rien.
- Les intensités sont en concurrence : une conversation couvre une inquiétude, qui remonte quand elle s'arrête.

## 5. L'objet et l'idée

Deux référentiels :

- **le réel** : les objets tels qu'ils sont, connus de l'application seule ;
- **le vécu** : l'idée que le héros se fait des objets, seul monde accessible au joueur.

L'idée agit comme un objet très proche, avec son intensité, mais elle **porte sur autre chose et peut se tromper**. Un souvenir est une idée tournée vers le passé, une attente une idée tournée vers l'avenir.

L'écart entre l'idée et l'objet est un ressort du jeu :

- **se tromper** : l'idée est fausse ;
- **être manipulé** : quelqu'un change l'idée sans toucher à l'objet ;
- **connaître les autres** : l'idée se rapproche de ce qu'ils sont ;
- **se connaître** : le héros a aussi une idée de lui-même.

L'inspiration est Spinoza : une idée est plus ou moins adéquate, et comprendre rend plus libre. Le jeu s'en écarte sur un point, puisque le corps et la psyché y agissent l'un sur l'autre.

**Le récit est juste sur ce qui est perçu et peut se tromper sur le sens.** « Il baisse les yeux » est vrai, « il me méprise » est une idée. Sans indices fiables, le joueur ne pourrait pas découvrir son erreur.

L'écart est négligé pour les choses insignifiantes.

## 6. Les traits, des filtres

Un trait **amplifie, diminue, annule ou inverse** un signal : la même odeur plaît à l'un, déplaît à l'autre et laisse le troisième indifférent.

- **Un trait est stable et général**, une idée est acquise et vise une chose précise.
- **Le joueur connaît certains traits et pas d'autres.** Il découvre les autres par les réactions du héros.
- **Chaque trait a une intensité.** « N'aime pas la viande » va de la simple gêne au dégoût, à la nausée, voire au blocage.

## 7. Les objets hors des cercles

Un objet sorti des cercles continue d'exister. Il peut évoluer, revenir, ou entrer en contact pour la première fois. C'est le cycle du récit :

- **la pente** dit comment l'objet change sans le héros ;
- **le metteur en scène** choisit quand et sous quel angle il entre en contact, jamais l'issue.

## À trancher

- **Quelles choses sont insignifiantes** ? Proposition : une personne a toujours une idée séparée ; une chose n'en a une que si un écart apparaît ou si elle compte pour le héros.
- **Le blocage** : proposition, un trait agit deux fois. Avant l'acte il résiste, et au plus fort il l'empêche ; après l'acte, il produit l'effet.
- **L'évolution au loin** : proposition, ne pas la calculer à chaque tour, mais au retour de l'objet, d'après sa pente et le temps écoulé.
- **L'idée au loin** : proposition, elle reste figée au dernier contact, donc l'écart se creuse tout seul.
- **Les objets nouveaux** : le metteur en scène peut-il en faire naître, ou doivent-ils découler de ce qui existe déjà ?
