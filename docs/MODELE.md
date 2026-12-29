# Modèle conceptuel

Une réflexion sur ce que l'application modélise : le héros, le monde autour de lui et ce qui passe de l'un à l'autre. Ce document ne dit pas ce qui est construit. Il part des deux cycles de [NOYAU.md](NOYAU.md) et n'a pas encore été confronté au reste des règles ni au code.

L'image de départ est le *Truman Show* : le joueur est Truman, l'application et l'IA modélisent son monde et le mettent en scène.

## 1. Le héros et les objets

**Un objet est tout ce qui n'est pas le héros** : un vêtement, un lieu, un évènement, un NPC. Le corps et ses parties ne sont pas des objets : ils font partie du héros.

Le héros a trois couches :

- **le joueur**, au cœur : il veut, tente et lit ce qui lui revient ;
- **la psyché** : ses traits, ses idées ;
- **le corps**, l'enveloppe, qui a aussi ses traits.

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

Exemple : un héros sans billet dans un train. L'épaisseur des flèches montre l'intensité, les bulles violettes sont les idées du héros, et le vert marque ce qui a changé hors des cercles.

![L'histoire du train, en quatre moments](schemas/train.png)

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

**Une idée reste figée** tant que rien ne vient la changer : un contact, une nouvelle, une manipulation. Son contenu ne bouge pas, mais son intensité peut varier.

**L'écart est négligé pour les choses insignifiantes.** Une personne a toujours une idée séparée. Une chose n'en a une que si un écart apparaît ou si elle compte pour le héros : la bague qu'il croit en or, pas ses chaussettes.

## 6. Les traits, des filtres

Un trait **amplifie, diminue, annule ou inverse** un signal : la même odeur plaît à l'un, déplaît à l'autre et laisse le troisième indifférent.

- **Un trait est stable et général**, une idée est acquise et vise une chose précise.
- **Le joueur connaît certains traits et pas d'autres.** Il découvre les autres par les réactions du héros.
- **Chaque trait a une intensité.** « N'aime pas la viande » va de la simple gêne au dégoût, à la nausée, voire au blocage. Le joueur peut connaître un trait sans en connaître la force.

**La psyché et le corps ont chacun leurs traits.** Un genou sensible amplifie un choc sans que la psyché intervienne.

**Un trait agit deux fois** : à l'aller, quand le héros agit sur l'objet, et au retour, quand l'objet agit sur le héros.

![Un trait agit à l'aller et au retour](schemas/trait.png)

| Intensité | À l'aller | Au retour |
|---|---|---|
| faible | rien | simple gêne |
| moyenne | il traîne les pieds | dégoût |
| forte | il faut insister | nausée |
| extrême | blocage : il n'y arrive pas | l'objet n'est pas atteint, mais l'échec se ressent |

## 7. Le moral

**Le moral est la somme, à l'instant t, de tout ce qui agit sur le héros, une fois passé par ses traits.** Il se déduit, il ne s'enregistre pas.

![Le moral, somme de ce qui agit](schemas/moral.png)

- **Les idées comptent comme les objets.** Une insulte pèse encore une heure après parce que son souvenir agit toujours.
- **Tout compte dans la somme, même ce que le joueur ne lit pas.** Plusieurs petites gênes sous le seuil donnent un malaise sans nom.

## 8. Les objets hors des cercles

Un objet sorti des cercles continue d'exister et **évolue entre son départ et son retour**. Un objet jamais rencontré peut aussi entrer en contact pour la première fois.

Dans l'histoire du train (chapitre 4), le contrôleur et le voisin quittent les cercles quand le héros s'enferme. Pendant ce temps, le voisin le dénonce. Au retour, tous deux ont changé, mais l'idée du héros est restée figée : il croit encore le voisin sympa. **L'écart se creuse tout seul.**

C'est le cycle du récit :

- **la pente** dit comment l'objet change sans le héros ;
- **le metteur en scène** choisit quand et sous quel angle il entre en contact, jamais l'issue.

### Tout ce qui peut arriver à un objet

Un rond vert a changé depuis le départ. Le cercle violet est l'idée que le héros se fait de l'objet : **plus il est décalé, plus l'idée est fausse**. Sans cercle violet, le héros ignore l'objet. L'idée est dessinée près de son objet pour montrer l'écart, mais elle se trouve dans la psyché. « Apparaît ? » reste à trancher.

![Toutes les possibilités](schemas/possibilites.png)

## 9. Ce que les deux cycles ajoutent

Présent dans les cycles de [NOYAU.md](NOYAU.md), pas encore placé dans ce modèle :

- **l'état** : fatigue, ivresse, manque, qui règlent la force d'un signal à côté des traits ;
- **le but** du héros, vers lequel le metteur en scène peut faire faire un pas ;
- **le hasard**, qui tranche la réussite et la gravité avant le récit ;
- **le relevé**, qui lit le récit pour noter ce qui a changé ;
- **le rythme de la mise en scène** : après chaque nuit, ou quand plus grand-chose n'attend.

## À trancher

- **La faim et la fatigue dans le moral** : aucun objet ne les porte. Proposition : l'état du corps compte dans la somme, comme une idée.
- **Le plus et le moins** : proposition, garder les deux totaux à côté de la somme, pour distinguer un héros indifférent d'un héros partagé.
- **Les objets nouveaux** : le metteur en scène peut-il en faire naître, ou doivent-ils découler de ce qui existe déjà ?
- **« Ce que le héros ne sentirait pas n'existe pas dans le jeu »** (NOYAU.md) : à concilier avec les objets éloignés, qui existent sans être sentis.
