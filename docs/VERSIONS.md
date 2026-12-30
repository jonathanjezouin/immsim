# Versions du jeu

Le numéro est affiché en bas de la page et en tête de chaque rapport. Il se change dans `src/base.js` (`VERSION`), avec une entrée en tête de ce journal. Chaque fichier de `src/` porte aussi la version où il a changé pour la dernière fois : `index.html` la compare à sa liste et signale un fichier oublié.

- **Premier nombre** : les parties gardées ne marchent plus, ou le jeu change de nature.
- **Deuxième** : une nouveauté pour le joueur.
- **Troisième** : des corrections seulement.

L'ancienne application s'arrête à la version 2.25.0 ; elle est archivée dans l'historique git, au commit `b48777b`. Le jeu repensé de zéro commence donc à 3.0.0.

## 4.0.1 — 30 décembre 2026 : des effets mieux dosés

- **Le moral ne plonge plus en quelques tours** : « beaucoup » est réservé à ce dont on se souvient un mois plus tard, plusieurs effets dans le même sens ne s'additionnent plus tout à fait, et un moral bas ne rend plus tout plus lourd.
- **Ce qui est déjà compté ne l'est plus une deuxième fois** : repenser le soir à une critique ne fait pas une nouvelle peine. Le silence, la lumière ou un paysage ne sont pas des évènements, un corps tendu n'est pas une cause.
- **Un trait ne naît d'un choc** que lors d'un vrai drame.
- **Décider de lutter contre un trait** est une décision : pas de dé, et le corps ne lâche pas.
- **Avant d'agir**, ce qui tente ou freine doit s'appuyer sur les mots de l'action.
- **Un suivi qui redit un trait** (sa pudeur, pour quelqu'un de pudique) ne compte plus en double.
- **L'écran** ne dit plus « moins fort » pour un trait de force ordinaire.
- **Création** : quelqu'un nommé ainsi, « Karim, un collègue », est toujours dans la fiche ; un déjeuner repoussé après le travail devient un dîner ; un endroit est ouvert quand le héros y a ses habitudes.
- **Essai de la 4.0** : trois scènes de plus, et le moral de chaque tour.

## 4.0.0 — 29 décembre 2026 : tout ce qui touche le héros passe par qui il est

- **Un trait est un filtre** : un même fait pèse plus, moins ou autrement selon les traits du héros, la personne qui est là et son état. Les traits visibles, qui n'étaient que des mots, comptent maintenant comme les traits cachés ; un trait caché pèse autant qu'un autre, seul son nom manque.
- **Aucune liste de faits** : après chaque scène, l'IA prend chaque trait, chaque personne présente et chaque état, et dit si la scène le touche, avec une citation. « Rien » est la réponse normale. L'application calcule : trois effets au plus, un même fait ne fait qu'une ligne, et la troisième fois de la journée ne fait presque plus rien.
- **Avant d'agir** : ce qui tente ou freine le héros se voit dans le récit. Un frein très fort demande un dé, même pour un geste simple ; il ne décide jamais à la place du joueur.
- **Laisser faire, assumer, lutter** (Moi) : cela vaut pour chaque trait. Assumé, il ne bouge plus et coûte moins, mais jamais rien. En luttant, chaque jour où l'on agit contre lui fait un pas : 5, 10 ou 20 selon sa force. Sans lutter, il bouge deux fois plus lentement, dans les deux sens.
- **Un trait peut naître** de ce qu'on refait cinq jours différents ou, rarement, d'un choc.
- **Ce que j'éprouve pour les autres** (Gens), distinct de ce qu'ils éprouvent pour moi, change lentement selon ce qu'on vit ensemble.
- **Un état** (une fièvre, une entorse) passe avec le temps, le repos et les soins, et change ce que le reste fait ressentir.
- **Le jeu dit pourquoi** : chaque ligne du moral montre ce qui la rend plus forte ou plus faible, et chaque trait montre les pas déjà faits.
- **Un besoin contre lequel on lutte** ne disparaît plus toujours en 14 jours : 7, 14 ou 28 selon la vitesse à laquelle il revient.
- **Essai de la 4.0** (Partie) : treize scènes écrites d'avance, lues par l'IA pour des héros différents, puis huit tours joués.

## 3.23.0 — 29 décembre 2026 : l'argent de la famille, et l'appel qu'on ne fait qu'ouvrir

- **L'aide de tous les mois et le coup de main** (Affaires) : le jeu sait qui verse l'aide régulière, et la distingue d'une somme demandée en plus. Une somme promise en lettres (« quatre cents euros mardi ») est comprise ; la même somme n'est jamais promise ni versée deux fois.
- **Qui a demandé quoi** : chaque demande d'argent est gardée, avec la réponse. Redemander est plus difficile ; demander « ça arrive quand ? » ne crée pas une nouvelle promesse. La suite de la vie ne redonne plus la tâche de réclamer ce qui est réglé, et l'argent promis compte pour savoir si l'on pourra payer.
- **Ouvrir une conversation** (Tour) : « je m'isole pour appeler papa à 12 h 30 » s'arrête quand il décroche et dit son premier mot. C'est le héros qui appelle.
- **Ce que chacun ressent au fond** (Gens) : trois choses séparées, l'affection, la confiance et l'estime, en plus de ce qui s'est passé ces jours-ci. Le ton en vient : quelqu'un de bourru s'adoucit avec qui il aime. Cela bouge lentement (conversations, promesses tenues ou non, dettes rendues, demandes d'argent répétées) et compte quand on demande quelque chose.
- **Essai de la 3.23** (Réglages) : une étudiante aidée par ses parents, en neuf étapes.

## 3.22.0 — 29 décembre 2026 : le monde coupe la parole

- **Interrompu en pleine action** (Tour) : pendant une action d'au moins trois quarts d'heure, même « jusqu'à la fin », quelqu'un peut s'adresser au héros avant qu'elle finisse. L'heure s'arrête là, le cours ou le travail reste en cours, et le joueur répond, puis le reprend. En cours, c'est souvent le professeur ou un voisin ; au travail, un collègue ou un client. Jamais pendant une évaluation, le sommeil, une conversation ou une action jouée au dé.

## 3.21.3 — 29 décembre 2026 : la réponse appartient au joueur

- **Le récit** (Tour) : quand quelqu'un aborde le héros, cela vient à la fin de la scène, et le récit s'arrête sur sa demande. Le héros ne dit plus oui ou non, même d'un signe de tête, si le joueur ne l'a pas écrit ; si l'IA le fait quand même, le jeu coupe après la demande.

## 3.21.2 — 29 décembre 2026 : l'essai de la 3.21.1

- **Plus de vie sans carte** (Lieux, Emploi, Vies) : si l'IA répond mal à la création, l'app écrit une carte et une semaine ordinaires. Une vie déjà commencée sans carte la reçoit au tour suivant, avec sa semaine de cours ou de travail et sa première évaluation. Le bouton « Décrire mes lieux et mes habitudes » demande lui aussi la semaine entière.
- **De vrais rendez-vous** (Emploi, Vies, Suivis) : réviser ou ranger seul est une tâche à faire dans la journée, sans heure. Un appel ou une visite que personne ne peut prévoir n'est plus écrit dans l'emploi du temps. « Cours de… » isolé laisse la place à la semaine de cours.
- **Changer de travail** (Emploi) : chercher ou postuler ne se rate plus, même quand l'IA rattache le geste au but du héros, et ne compte plus pour une autre tâche.
- **La semaine** (Lieux) : une habitude nommée « perso » reçoit un vrai nom, réviser à la bibliothèque n'est plus un cours, un atelier ne fait plus d'un salarié un élève, une journée de travail ne s'écrit plus deux fois.
- **Prévenir d'une absence** n'annule plus les devoirs personnels. **Le récit** ne rouvre plus sur la dernière phrase de la scène d'avant.

## 3.21.1 — 29 décembre 2026 : l'essai de la 3.21.0

- **La journée de travail** (Lieux) : « gérer les stocks à 9 h » écrit sur la fiche ne remplace plus la journée de travail ; le point sur le travail a donc lieu. Lire chez soi le soir n'est plus un cours.
- **Changer de travail** (Emploi, Argent) : lire des annonces se fait sur place et ne se rate plus. Postuler sans annonce en fait chercher. Une place obtenue dans le récit a toujours des jours, un lieu et des heures, même si l'IA répond mal, et commence le jour dit. Une visite à sa mère ne devient plus le travail. « Je vais au travail » mène à la nouvelle place.
- **Les notes** (Emploi) : la note est décidée avant le récit, qui dit donc la même que le jeu. Sans note nouvelle, il n'en invente pas.
- **L'évaluation** (Tour, Emploi) : personne n'interrompt une copie ; sortir après l'avoir rendue n'est plus une faute.
- **À la création** : le vrai lieu des cours ou du travail est demandé, les habitudes ont un nom parlant, et le premier loyer peut être payé.
- **Le récit** (Présence, Tour, Gens) : la phrase du joueur n'est plus recopiée dans le début ; une réplique ou une phrase déjà lue revient moins ; un mot abîmé ne devient plus une personne.
- **L'essai** : l'étudiante dort le soir, et non à midi ; une réponse illisible de l'IA est citée dans le rapport.

## 3.21.0 — 29 décembre 2026 : l'emploi du temps et le métier

- **Une semaine entière** (Emploi, nouveau fichier ; Lieux, Vies) : à la création, une question à part demande la semaine ordinaire, avec un cours par matière ou les vrais jours et heures de travail, puis le sport, la famille, les courses. Les heures dites dans la phrase du joueur sont respectées à la minute.
- **Sept jours affichés** (Écran) : l'onglet Temps montre toujours les sept jours qui viennent, puis ce qui est plus loin.
- **Rien de professionnel un jour libre** (Emploi, Suivis) : l'IA connaît les jours de la semaine et la semaine du héros ; ce qu'elle place mal est déplacé au prochain jour travaillé. « La sortie des cours » suit la vraie fin des cours. Ce qui est privé ne tombe plus au milieu d'un cours.
- **Prendre, décaler, annuler** (Écran, Gestes) : un petit formulaire et des boutons. Avec quelqu'un, le bouton écrit une phrase à envoyer. Annuler clairement suffit : cela ne dépend plus de la lecture de l'IA.
- **Prévenir d'une absence** : maladie ou congé, accepté ou refusé selon le délai et la fréquence.
- **Évaluations** : contrôles pour qui étudie, avec une note quelques jours après ; point sur le travail pour les autres, avec parfois une augmentation. Réviser compte.
- **Changer de travail** (Argent, Emploi) : chercher, postuler, passer l'entretien, puis d'autres jours, un autre lieu, un autre responsable et une autre paie. Une place obtenue dans le récit reçoit aussi ses horaires. On peut demander une augmentation.
- **Études et emploi ensemble** : les deux tiennent dans la même semaine.
- **Les règles d'ici** : plus demandées ni affichées dans un monde ordinaire d'aujourd'hui.
- **Essai de la 3.21** : deux vies courtes, une étudiante et un salarié, 18 tours, avec un bilan en tête.

## 3.20.2 — 28 décembre 2026 : l'essai court de la 3.20.1

- **Affaires** : un sac posé au pied de la chaise repart avec le héros ; un même vêtement n'est plus noté deux fois ; le téléphone du héros n'est plus un équipement du lycée.
- **Emploi du temps** : « se rendre au lycée » et « cours » ne font plus qu'un ; « on se capte en cours » n'est plus un rendez-vous ; ranger son bureau ne se fait plus depuis la classe.
- **Au téléphone** : la conversation continue tant que personne n'a raccroché ; une promesse dite en passant est retenue.
- **Le récit** : « ma mère » et non « Nadia » ; les mots fétiches et « je lui lance » reviennent moins ; une chose qu'on laisse passer se dit.
- **L'essai** : il ne compte plus la fiche de départ parmi les rendez-vous pris en parlant.

## 3.20.1 — 28 décembre 2026 : ce que le test complet a montré

- **Le travail** : faire sur place, à l'heure dite, ce que dit un rendez-vous compte toujours. Une journée manquée ne coûte qu'une fois. Une longue obligation n'est plus finie aux deux tiers : partir avant la fin se voit.
- **Les évènements** : quelqu'un n'agit devant le héros que s'il peut être là ; sinon il attend. Un patron mécontent ne félicite plus.
- **Le corps** : fumer, boire ou appeler n'arrive plus « tout seul ». Un café n'est plus un repas ; un verre bu compte, même si la soirée tourne mal.
- **Les vêtements** : on met des chaussures pour sortir, on pose son manteau à l'intérieur et on le reprend en partant ; une jupe remplace le pantalon.
- **Parler sans guillemets** : « Tiens Clara, je t'ai pris un café » s'adresse à Clara, plus au jeu.
- **L'argent** : ranger un billet déjà reçu ne le compte pas deux fois.
- **Le récit** : une nuit ou une sieste demandée se raconte ; les souvenirs portent le bon jour ; un trajet n'est interrompu qu'une fois ou deux pour le même rendez-vous ; moins de phrases reprises.
- **Les gens** : un voisin n'habite plus chez le héros ; tailles et poids écrits sans unité sont compris.

## 3.20.0 — 28 décembre 2026 : mes listes de traits

- **Des listes à toi** : un nom, jusqu'à soixante traits, autant de listes que tu veux (trente au plus). Elles servent à toutes les vies.
- **Pour le héros** : à la création ou en jeu, une ou plusieurs listes remplissent d'un geste les traits parmi lesquels le jeu tire.
- **Pour quelqu'un** : dans Gens, sous son nom, « Ajouter en secret » lui donne un trait tiré d'une liste. Il se découvre comme les autres, à des signes ; les fausses réponses viennent de la même liste.
- **Tout enregistrer** : un seul fichier garde toutes les parties et toutes les listes. À l'ouverture, rien d'ici n'est remplacé sans accord. Le fichier d'une seule partie emporte aussi les listes.

## 3.19.3 — 28 décembre 2026 : des rendez-vous justes, des paroles au bon personnage

- **Rendez-vous** : l'heure notée est celle qui a été dite, jamais une autre. Une proposition attend la réponse du joueur. « On annule » annule, même si l'autre le prend mal. « Ce soir », sans heure, se note sans heure. Un endroit n'est noté que s'il a été dit et qu'il est ouvert.
- **Les paroles du héros restent les siennes** : si le conteur les donne à quelqu'un d'autre, la scène est récrite.
- **Plus de phrases trouées** (« t'avais oublié ton. ») : le mot manquant est redemandé à l'IA.
- **Moins de refrains** : « vent frais » ou « col de mon pull » ne reviennent plus d'une scène à l'autre.
- Une heure souple ne réveille plus celui qui dort.

## 3.19.2 — 28 décembre 2026 : ce que le premier essai a montré

- **Le passé commun se lit enfin** : l'IA l'écrivait sans les mots attendus, le jeu n'en gardait que « tu » ou « vous ». Les parties en cours le retrouvent.
- **Les gens nommés dans la phrase de départ** sont toujours parmi les proches, avec leur lien : un meilleur ami n'est plus un inconnu, et « ma mère » est reconnue.
- **Confirmer un rendez-vous** (« à 13 h 30 alors ! ») ne fait plus sauter le temps jusqu'à lui. Un hochement de tête du récit n'engage plus le héros. Un endroit nouveau est ajouté à la carte.
- **Une conversation reste ouverte** : personne ne s'en va ni ne raccroche tant que le joueur n'a pas pris congé.
- **Moins de redites** : ni les phrases de la scène d'avant, ni le même temps qu'il fait, ni les mêmes objets à chaque réplique.
- Une question posée à quelqu'un n'est plus prise pour une question au jeu. « Je vais en cours » ne se fait plus en courant.

## 3.19.1 — 28 décembre 2026 : un essai pour vérifier la 3.19

- **Essai de la 3.19** (Partie, Essais) : 16 tours joués par l'IA dans une vie d'étudiant. Le rapport s'ouvre sur un bilan (OK, RATÉ, À LIRE) : cours par morceaux, conversation, passé commun, rendez-vous pris, déplacé puis annulé. Le récit seul suit, avec l'avis de l'IA.
- Un cours déjà commencé et suivi « jusqu'à la fin » s'arrête à son heure, au lieu de durer une fois de plus en entier.
- Le rapport dit quand un tour est un morceau d'une longue tâche ou une conversation.

## 3.19.0 — 28 décembre 2026 : un récit qui se lit seul, un emploi du temps qui vit

- **Un cours ne file plus d'une traite** : « je vais en cours » s'arrête à l'arrivée. Une obligation de deux heures ou plus se vit par morceaux de 45 à 110 minutes, chacun fini sur un moment où l'on peut agir. « Toute la matinée », « jusqu'à la fin » ou une durée la font d'une traite.
- **Heure stricte ou souple** : un cours, un train, un soin n'attendent pas ; un café ou un footing n'interrompt pas l'action pour quelques minutes et laisse de la marge. Dans Temps, toucher « heure stricte » ou « heure souple » pour changer.
- **Rendez-vous pris en parlant** : ce qui est convenu dans une conversation, même proposé par quelqu'un d'autre, entre dans l'emploi du temps ; un rendez-vous peut aussi y être déplacé ou annulé.
- **Un récit qui se suit** : le conteur enchaîne sur la dernière phrase et raconte aussi ce que le héros dit et fait ; il ne met plus de côté la personne à qui l'on parle, ni les mots du sujet en cours. Dans une conversation, pas d'incident ni de sensation obligée, et des scènes plus longues.
- **Des paroles plus naturelles** : des répliques comme à l'oral, selon le milieu et l'époque, et une façon de parler propre à chacun.
- **Un passé commun** : chaque proche a une histoire avec le héros (depuis quand, des souvenirs précis, ce qui n'est pas réglé, tu ou vous). Elle se lit dans Gens, se corrige, et s'enrichit de ce que l'on vit. Une partie en cours la reçoit au prochain tour.
- **Lire le récit seul** : dans Partie, cacher ses phrases et les détails, ou copier tout le récit.

## 3.18.0 — 27 décembre 2026 : des corps en chiffres et des gens tirés au sort

- **Les gens** : beauté, présence, taille, corpulence, traits et force de chaque trait sont tirés au sort par l'app ; la plupart sont ordinaires. L'IA ne fait plus qu'habiller ce tirage.
- **Taille et poids en chiffres**, pour le héros et pour les autres. Ce que le joueur écrit dans sa phrase passe d'abord. Le mot qui décrit la silhouette découle des deux nombres, et le poids suit le corps qui change.
- **Changer un nom** : dans Gens, toucher le nom de quelqu'un. Il change partout, même dans ce qui est déjà raconté.
- **Ce dont j'ai la charge** : plus de lieux publics ni de bouton « Nettoyer » chez les autres ; seules mes affaires restées là-bas y figurent.

## 3.17.0 — 27 décembre 2026 : des gens ordinaires, et du temps pour les connaître

- **Les proches sont plus naturels** : le conteur ne reçoit plus la liste des traits de chacun à chaque tour. Un caractère ne joue que lorsqu'il y a quelque chose à décider, sur le fond et pas dans les gestes. La plupart des scènes ne montrent aucun trait. Les mimiques déjà vues sont relevées et interdites aux scènes suivantes.
- **Connaître quelqu'un prend du temps** : un trait est marqué, net ou discret. Il faut plusieurs signes et des heures ensemble pour un trait marqué, des jours pour les autres. L'écran dit ce qui manque encore.
- **Se connaître aussi** : un trait caché du héros se devine après l'avoir senti trois fois, sur plus d'un jour.
- **Moral** : un seul chiffre par sujet, et leur somme donne le moral. Un même moment ne compte plus deux fois. Toucher une ligne montre d'où elle vient, et permet de la retirer ou dit pourquoi elle ne se retire pas.
- **Laisser faire, assumer, lutter, cacher** : chaque position montre ses effets réels, avec les chiffres du jeu, et ce que changeraient les autres.

## 3.16.1 — 26 décembre 2026 : corrections du test de Faustine

- **Chez quelqu'un** : « Je me rends chez Margaux » mène chez Margaux, plus chez soi. Rembourser ce qu'on a en poche ne demande plus de dé.
- **S'habiller** : le conteur ne retire plus un haut ou un bas que le joueur n'a pas ôté. Personne ne sort sans haut par oubli.
- **Dehors, dedans** : se demander quel temps il fait n'est plus une sortie ; rentrer réchauffe ; devant une boutique fermée, on reste dehors.
- **Suivis et secrets** : un acte écrit par le joueur compte toujours ; un acte vu par quelqu'un n'est plus caché ; un secret appris l'est aussi dans le suivi.
- **Travail** : sans ligne HABITUEL, la journée de travail vient de l'endroit où le héros passe ses heures. « Avant de fermer à 17 h » mène à 17 h. L'argent des clients reste en caisse. Une cliente ne décide pas de la place du héros.
- **Choses cassées** : le conteur sait qu'elles ne servent plus ; un chauffage en panne refroidit la pièce ; l'heure dite par le réparateur est la bonne, sans double rendez-vous.
- **Alcool et café** : servir un verre n'est pas le boire ; un café n'assomme plus et ne dure pas deux jours.
- **Lecture** : une réplique entre guillemets n'est plus une question au jeu ; un éloge du héros ne réveille plus la jalousie ; un verre pris chez soi n'est plus un objet reçu ; se relever et marcher remettent debout.
- **Création** : plus de barres en trop, moins de mots anglais.

## 3.16.0 — 26 décembre 2026 : ce qui trouble le jugement

- **Alcool, drogues, remèdes, café** : l'IA dit ce que la chose fait, parmi neuf effets (désinhibe, ralentit, endort, excite, déforme, angoisse, euphorise, soulage, éveille), quand elle agit et combien de temps. L'app ne connaît aucune substance.
- **Le joueur décide, ce corps-là exécute** : les gestes d'adresse ratent plus, on résiste moins à ce qui nous travaille, un secret peut échapper, on peut s'endormir malgré soi. Ce qu'on croit voir n'est pas compté comme arrivé.
- **Ce qu'on ne sent plus** pèse moins un temps, sans disparaître. Trop, c'est le malaise ; ensuite viennent la retombée, la mauvaise nuit ou le trou de mémoire.
- **Manque de sommeil** : à partir de vingt heures de veille, il agit comme le reste.
- **Fierté du ménage** : elle dépend de ce que la propreté compte pour le héros.
- Nouveau fichier : `trouble.js`.

## 3.15.0 — 26 décembre 2026 : l'état des lieux

- **Chaque lieu a un état** : propreté, ambiance, tenue attendue ou exigée, et quelqu'un qui l'entretient (moi, moi et un proche, une personne payée ou non, le personnel, personne). Il se dégrade quand on y vit et que personne ne s'en occupe.
- **Le ressenti vient du héros** : indifférent, ordinaire ou exigeant, il réagit à la propreté de tout endroit, pas seulement de chez lui. Un besoin de propreté se nourrit du lieu où il se trouve. « Entretenir ma maison » n'est plus un suivi.
- **À ma charge** : nettoyer prend du temps selon l'état ; on peut demander à un proche, partager ou payer quelqu'un. Un proche fâché ou une personne qu'on ne peut plus payer ne vient plus.
- **Les choses s'usent et cassent** : on répare soi-même, on fait venir quelqu'un, on remplace, avec un prix et quelqu'un qui paie. En attendant, le corps le sent.
- **Tenue** : l'app compare ce qui se voit à ce que le lieu attend. Si c'est exigé, on peut ne pas entrer.
- Nouveau fichier : `etats.js`.

## 3.14.0 — 26 décembre 2026 : ce qu'on voit, comment on se tient, où l'on range

- **Longueur, manches, coupe, transparence** : chaque vêtement a une coupe, qu'on peut corriger dans la fiche. Des collants se voient sous une jupe au genou, pas sous un pantalon ; un tissu fin ou trempé laisse deviner ; une poche pleine fait une bosse.
- **On voit, on devine, c'est caché** : trois listes au lieu de deux. Un tatouage honteux qui se voit pèse beaucoup, deviné il pèse un peu ; l'app dit quel vêtement le cacherait. On peut remonter ses manches, ouvrir ou fermer.
- **Position** : debout, assis, accroupi ou allongé. Le poids porté se sent moins assis ou couché, mais se relever trop chargé peut échouer. Assis, une jupe remonte et les pieds se reposent.
- **Ordre** : ce qu'on porte se trie de l'extérieur vers la peau, ou de la tête aux pieds. L'armoire se range par meuble et par genre ; le joueur crée ses rangements et choisit où va chaque genre de chose. Un meuble où tout se mélange fait perdre du temps.
- Nouveau fichier : `regard.js`.

## 3.13.1 — 26 décembre 2026 : corrections du test de Julia

- **Travail** : arriver à l'heure compte, même si la scène ne le dit pas ; « je travaille, puis je pars » fait partir à la fin, pas au début.
- **Dehors** : sortir devant la porte ou sur le trottoir donne froid comme un trajet. « Sans manteau » le laisse à la maison ; sinon on le prend en sortant, avec son sac, et on l'ôte en rentrant. Un manteau, un pull et un jean suffisent de nouveau par temps froid.
- **Chez les gens** : on peut aller chez quelqu'un dont l'adresse n'est pas sur la carte.
- **Armoire** : écrite en trois fois, elle n'est plus coupée ; trois culottes identiques restent trois ; une seule sous-couche à la fois ; l'origine est lue même sans étiquette ; la boutique est relue si elle paraît vide.
- **Ce qui me travaille** : « je veux arrêter » veut dire lutter, « en cachette » cacher ; les autres difficultés de la phrase deviennent des suivis.
- **Objets** : la cigarette sortie de sa poche ou les crayons du bureau ne sont plus « reçus » ; ce qu'on tenait finit rangé.

## 3.13.0 — 26 décembre 2026 : une vraie armoire

Les parties en cours continuent ; un bouton « Compléter ma garde-robe » leur donne le reste.

- **D'où ça vient** : chaque vêtement a une origine (marque, artisan, région, proche), une qualité et un renom, selon le monde. Le conteur et les autres le voient.
- **État et propreté** : chaque jour porté use, d'autant plus vite que c'est mal fait. La sueur et les taches salissent, une chute déchire. On lave (et il faut que ça sèche), on répare, on jette.
- **Une armoire entière** à la création : rechanges, hauts, bas, nuit, mi-saison, chaussures ; peu de chose pour qui n'a rien.
- **Argent** : une valeur de revente selon l'état et le renom ; vendre demande un acheteur. Dans un endroit qui en vend, l'onglet Affaires montre cinq vêtements et leur prix.
- **Ce que ça fait** : être vu dans du beau ou du neuf, dans de l'abîmé, n'avoir plus rien de propre, se séparer de ce qu'on aimait.
- **Correction** : un vêtement acheté ou reçu pendant la partie peut maintenant se porter.

## 3.12.0 — 26 décembre 2026 : le temps qu'il fait

Les parties en cours continuent, avec le temps habituel de leur saison.

- **Un climat** par vie : froid, chaleur, pluie, neige, vent, selon la saison, l'heure et le lieu. Il fait plus ou moins bon dans chaque endroit, selon le monde et les moyens.
- **Le corps le sent** : trop peu couvert, on a froid ; trop couvert, trop chaud ; sans rien contre la pluie, on est mouillé jusqu'à ce qu'on se change ou qu'on sèche. Marcher réchauffe, le vent refroidit.
- **À l'écran** : le temps à côté de l'heure ; dans Affaires, ce qu'on sentirait dehors habillé ainsi, et le temps dans six heures.
- **Une ligne, une pièce** : « culotte et soutien-gorge » devient deux vêtements, y compris dans les parties en cours.
- **Ce qui me travaille** (ex-« Ce que je surveille en moi ») : jusqu'à cinq, avec ce qui les fait monter et retomber, et des choix écrits en clair. Une nouvelle vie ne commence plus toujours par « lutte, caché », et peut en avoir deux.
- **La bonne chose du départ** n'est plus toujours à +7 : parfois absente (le souci du départ l'est alors aussi), +3 ou +7, et elle s'efface.
- **Inviter quelqu'un** à une heure précise crée un rendez-vous, et cette personne vient.
- **Corrections (test de Basile)** : agir sur un absent est un geste dans le vide, sans dé ni souvenir, et la scène reste où l'on est ; un lieu cité au téléphone n'emmène nulle part ; un billet rendu est compté même si la relecture cite mal ; l'argent ne « glisse » plus d'une poche ; deux habitudes ne tombent plus aux mêmes heures ; « dès demain » est retenu ; un absent n'a plus d'avis sur la tenue ; un inconnu ignore le prénom du héros.

## 3.11.0 — 26 décembre 2026 : qui est où

Les parties en cours continuent : elles apprennent une fois, au premier tour, où sont les gens.

- **Chaque personne habite quelque part** (avec le héros, tout près, même ville, loin) et passe à certains endroits, certains jours, à certaines heures. On le voit dans l'onglet Gens.
- **Le début** ne fait plus entrer quelqu'un de force : seul chez soi, on est seul, et le monde parvient par un signe.
- **À chaque scène**, le conteur reçoit la liste de ceux qui peuvent être là et de ceux qui n'y sont pas. Un absent se joint de loin ; qui habite loin ne passe pas à l'improviste.
- **Relecture** : si une scène montre quand même quelqu'un sans raison, elle est récrite une fois. Le rapport le dit.
- **Servir ou retrouver quelqu'un** qui est à un endroit connu, c'est y aller.
- **La phrase du joueur** est gardée et rappelée partout : si les parents paient le loyer, le héros ne le doit pas.
- **Le test de l'app** porte sur ces confusions : un étudiant seul dans sa chambre de bonne, un lundi à 7 heures.
- **Corrections (test de Roland)** : l'argent glissé dans la main est compté ; rendre ce qu'on doit n'est plus un coup de dé ; ce que fait quelqu'un d'autre ne devient plus une tâche ; « carnet » n'est plus coupé à « car » ; un lieu précis passe avant « chez soi » pour une attente ; les francs ne restent plus aussi un objet ; se déplacer ne fait de tort à personne ; « je ne t'oublie pas » n'est pas une promesse ; « dès demain, j'irai » devient une chose à faire ; qui m'en veut n'arrive pas en souriant ; quelques mots anglais de plus sont ôtés.

## 3.10.1 — 26 décembre 2026 : l'accueil

- **Le test automatique** est aussi sur l'accueil : on peut le lancer sans avoir de partie.
- **Supprimer une partie** : un bouton par vie sur l'accueil, avec confirmation.
- **Éric et Anselme** ne sont plus proposés. Une partie déjà commencée avec eux reste jouable, et se supprime comme les autres.

## 3.10.0 — 26 décembre 2026 : l'écran refait

Les parties en cours continuent.

- **Un accueil** : reprendre une vie, en créer une (avec l'avancement pendant l'attente), essayer une vie prête, ou ouvrir un fichier.
- **En jeu, l'essentiel reste en vue** : l'heure, le lieu, l'argent sur soi, le moral, ce qui pèse le plus et le prochain départ.
- **Après chaque tour, ce qui s'est passé** : ce qui était tenté, la difficulté, le dé demandé et obtenu, ce qui gênait, et chaque conséquence en clair. Les tours d'avant se rouvrent d'un geste, les questions posées au jeu restent dans le récit.
- **Six onglets** : Récit, Moi, Gens, Temps, Argent, Affaires. En bas de l'écran sur téléphone, à côté du récit sur ordinateur.
- **Ce qui était caché sans raison se voit** : toutes les lignes du moral, depuis quand et comment elles évoluent ; le corps (faim, sommeil, blessure et ce qu'on en sait, silhouette, charge) ; ce que les autres ignorent ; l'argent promis.
- **Restent secrets, exprès** : les traits cachés, ce que les gens taisent, ce qui se prépare, le nombre de pas jusqu'au but.
- **Mode sombre** selon l'appareil.
- **La page est découpée** : l'écran dans `index.html`, les règles dans onze fichiers de `src/`, par sujet.
- **Corrections (test de Milo)** : un achat payé « une pièce » est compté ; un suivi ne bouge plus pour un simple mot du décor ; les caractères étrangers sont ôtés de la fiche ; « jusqu'à la fermeture » dure jusqu'à la fin du service.

## 3.9.1 — 26 décembre 2026 : corrections (test de Bastien)

- **Qui est là** : une personne quittée, ou dont on parle seulement, n'est plus tenue pour présente ; la nuit, personne ne vient frapper sans raison.
- **Les lieux** : pousser la porte d'une boutique est un vrai déplacement, et elle est fermée la nuit. « Demain, j'irai… » attend demain, même sans lieu précis.
- **L'argent** : une avance promise est retenue sur la paie, même dite en plusieurs phrases ; « passe la prendre au bureau » demande d'y aller ; un chèque va sur le compte ; une dette déjà connue ne crée plus une promesse en double.
- **Ce qui n'a pas pu se faire** est marqué comme tel dans l'histoire : le récit ne croit plus aux 100 € jamais donnés.
- **Les relevés** : le tort ou le bien fait à quelqu'un doit être un acte du héros ; le pain mangé n'emporte plus la boîte de tomates ; un sac « sous le comptoir » est posé, il n'encombre plus les mains.
- **Les répétitions** : les chaussures qui font mal et l'allure remarquée ne reviennent plus à chaque scène.
- **La fiche** : si l'IA se met à répéter une ligne sans fin, elle est redemandée.

## 3.9.0 — 26 décembre 2026 : les savoir-faire, et corrections (test d'Oscar)

- **Les savoir-faire** : ils naissent de ce qu'on fait, progressent par la pratique (surtout quand c'est difficile, même en ratant) et rouillent après dix jours sans s'en servir. Cinq mots, pas de chiffre : débutant, je me débrouille, à l'aise, la main sûre, un vrai talent. Ils aident les dés et se voient dans les gestes. La fiche en donne deux ; le joueur peut en ajouter et en retirer dans « Ma vie ».
- **Les traits cachés** : une scène n'en réveille qu'un seul, et un même trait se repose deux tours ; un ventre qui se noue n'est plus une cause ; une réponse déjà donnée et fausse n'est plus proposée.
- **L'argent** : on ne paie que ce que le joueur dit payer, et jamais avec un argent qu'on n'a pas ; un loyer écrit deux fois n'est dû qu'une fois ; une partie payée est retenue ; l'argent promis pour demain arrive demain.
- **Le temps** : « demain matin, je file chez elle » ne s'y rend plus tout de suite ; un service déjà à l'emploi du temps n'est plus ajouté une deuxième fois.
- **Les gens** : une vraie réussite se voit chez la personne visée ; un sourire aimable ne compte plus comme un tort ; « Bruno » est reconnu pour Bruno Valli.
- **Le reste** : s'excuser ne blesse plus ; le blouson laissé au vestiaire y est ; un suivi dont l'IA oublie le nom n'est plus perdu.

## 3.8.0 — 26 décembre 2026 : le corps qui change, et corrections (test de Victor)

- **Le corps** : la force, le souffle et la corpulence changent lentement, par ce qu'on vit. Le corps a une habitude : bien au-delà, on a des courbatures le lendemain, puis on se renforce ; bien en deçà, pendant des semaines, on s'affaiblit. Cela se sent (une ligne, un geste raconté, un proche qui le remarque) et cela compte (ce qu'on peut porter, les gestes physiques). Des mots, jamais un poids ; aucun conseil ; rien pour un héros mineur.
- **L'emploi du temps** : « Merde, je suis en retard » n'est plus lu comme « mercredi », et le service a de nouveau lieu tous les jours prévus. Ce qui revient une fois par mois n'est plus compté chaque jour.
- **Les attentes** : un loyer n'est plus demandé trois fois ; « payer Valérie » se fait chez Valérie ; une tâche à faire sur place se fait tout de suite, sans attendre l'heure prévue.
- **Les gens** : le secret, ce qui blesse et ce qui touche ne sont plus décalés d'une case quand l'IA oublie les étiquettes.
- **Les traits cachés** : ce qui les réveille doit avoir un vrai rapport avec eux ; les occasions sont moins serrées ; le rapport dit combien ont été tentées.
- **Le reste** : on ne sort plus de sa poche l'argent qui est à la banque ; « mes chaussures » vaut pour des baskets ; rentrer chez soi, c'est être à l'intérieur.

## 3.7.1 — 26 décembre 2026 : le choix des traits cachés, et corrections (test de Cyprien)

- **À la création** : de 0 à 3 traits cachés, 1 si on ne touche à rien. La liste est facultative ; sans elle, l'IA imagine des traits qui vont à cette vie, et l'app en tire. En jeu, même règle.
- **Ils se font sentir** : ce qui réveille un trait est décrit de façon large, sans nommer personne, et une occasion le vise s'il ne s'est pas montré depuis quelques tours.
- **Les lieux** : pousser la porte d'une boutique, c'est changer d'endroit, donc quitter son poste. Les boutiques découvertes ferment la nuit. L'endroit d'une obligation habituelle existe toujours sur la carte.
- **L'argent** : un achat à crédit devient une dette, et ne s'obtient pas facilement ; une avance est reconnue même si l'IA ne dit pas le mot ; un loyer n'est plus à la fois prélevé et à payer.
- **Les affaires** : regarder une montre n'enlève plus la sienne, sortir son portefeuille n'en crée pas un deuxième, un achat fait pendant le service est gardé.
- **Le temps** : une très longue journée de travail compte une pause pour manger ; un rendez-vous d'une heure ailleurs arrête l'action ; une scène de deux minutes n'en raconte pas deux heures ; quelqu'un qui n'était pas là n'apparaît pas sans raison.

## 3.7.0 — 25 décembre 2026 : plusieurs traits cachés, tirés d'une liste

- **À la création** : combien de traits cachés (un à trois), et parmi lesquels. Les mots du joueur, des traits du jeu, ou les deux ; une liste vide laisse le jeu choisir. La demande peut aussi être dans la phrase : « deux traits cachés parmi jalousie, rancune et peur du vide ».
- **En jeu** : « + Trait caché » en ajoute parmi une liste, quatre au plus. « Ma vie » dit combien il en reste à découvrir, sans dire lesquels, et permet de retirer ceux qu'on a ajoutés.
- Chaque trait pèse ou fait du bien à sa façon, et se devine à part ; les réponses proposées viennent de la liste.
- « Recommencer » retire au sort dans la même liste.
- Corrections (test de Lucas) :
  - l'endroit que nomme le joueur passe avant le numéro choisi par l'IA ;
  - une facture n'est payée que si le joueur le veut ; une avance est retenue sur la prochaine paie ;
  - une parole blessante blesse toujours, et ce qui blesse ou touche chacun est lu même sans étiquette ;
  - un vêtement n'existe plus en double, une chose posée sur un comptoir n'en prend plus le nom, un outil pris au travail n'est pas à soi ;
  - déjà sur place, le service commence sans couper l'action ; la nuit s'arrête au réveil ; les commerces ferment la nuit.

## 3.6.0 — 25 décembre 2026 : l'argent et le métier

- **L'argent** : ce qu'on a sur soi et de côté, ce qui rentre, ce qui sort, ce qu'on doit et à qui, dans la monnaie du monde. Le récit dit ce qui est payé, l'app tient les comptes. On ne paie pas avec ce qu'on n'a pas.
- **Il se ressent** : une échéance qu'on ne sait pas payer pèse de plus en plus, une dette rendue soulage et touche la personne, une facture oubliée devient une dette.
- **Le métier** : une place, quelqu'un qui en décide, et ce qu'on y pense du héros. Retards, absences, départs avant la fin et travail bien fait la font bouger, jusqu'à la perdre ou en obtenir une meilleure. Les absences se voient sur la paie.
- Tout se modifie dans « Mon argent et mon métier » ; un bouton fait les comptes d'une vie déjà commencée.
- **Les gens** (test de Léo) : une parole blessante compte à chaque fois, sans dé, et davantage si elle touche au point sensible. « Maman » ou « mon frère » désigne la bonne personne. Demander à quelqu'un ce qu'il cache en montre plus souvent un signe. Une demande n'est plus une promesse, des excuses ne sont plus un tort.
- **Les lieux** (test de Clara) : une vie qui commence en plein service est au travail ; partir se sent tout de suite, et revenir reprend le service. Un texte qui agit et pose une question au jeu fait les deux.
- **Les affaires** : une chose ne bouge que si la scène en parle ; les vêtements sont rangés dans une armoire plutôt que sur la table de nuit ; le sac est à l'épaule.
- **Vitesse** : l'IA lit moins de texte pour comprendre, et les relevés se font en même temps.
- Un seul test automatique, « Lancer le test », remplace les deux précédents.

## 3.5.0 — 25 décembre 2026 : le caractère et l'apparence des gens

- **Un caractère** : chacun a trois traits, et souvent un quatrième dont il a honte et qu'il cache. Ce qui le blesse ou le touche compte plus que le reste dans le lien avec le héros.
- **Connu ou à deviner** : d'un proche, on connaît tout sauf ce qu'il cache. Les autres se devinent à leurs gestes, dans « Les gens » ; après trois signes, on a compris.
- **Une apparence simple** : silhouette, façon de s'habiller, présence, beauté. Quelqu'un qui en impose se laisse moins convaincre.
- Tout se modifie dans « Les gens » ; un bouton décrit ceux d'une vie déjà commencée.
- Corrections (test d'Iris) : l'endroit nommé par le joueur passe avant celui de l'attente ; un service commencé une demi-heure après l'horaire habituel garde sa durée ; une habitude à la maison ne coupe plus la nuit ; « rien » ne glisse plus.
- Les anciens tests automatiques sont retirés. Restent « Tester les proches » et « Tester le temps et les lieux ».

## 3.4.1 — 25 décembre 2026 : corrections du test des trajets (Pauline)

- Une réplique ou un geste bref n'emmène plus à un rendez-vous. « Y aller » s'arrête à l'arrivée : rien n'y est fait à ta place.
- Un service de huit heures n'est plus « fait » en deux minutes : il commence, dure, et partir avant la fin se sent.
- Un trajet interrompu reprend où il en était, et on n'est plus « chez soi » en chemin. Une petite habitude n'arrête plus une sortie.
- Demander à quelle heure partir donne la vraie réponse.
- Le même sac n'existe plus en trois exemplaires, et une chose rangée garde son nom.
- À la création, ce que la phrase annonce devient une attente, et aucun proche ne porte le prénom du héros.

## 3.4.0 — 25 décembre 2026 : le temps et les lieux

- **Une carte** : chaque vie a ses endroits, à tant de minutes de chez soi, avec le moyen d'y aller, ce que le trajet fait au corps et les heures d'ouverture. Un endroit découvert en jouant s'y ajoute.
- **Les trajets comptent** : l'app ajoute leur durée, plus longue aux heures où tout le monde se déplace. Un trajet dans la foule ou pénible pèse, un chemin agréable fait du bien. Courir raccourcit, si les vêtements le permettent.
- **Partir à l'heure** : le jeu affiche quand partir et s'arrête un peu avant. En retard, on est encore attendu un moment, mais cela se voit. Une porte fermée reste fermée.
- **Un emploi du temps** : « Mon temps et mes lieux » range rendez-vous, limites et obligations qui reviennent (travail, cours, soins), jour par jour.
- Tout se corrige dans la fiche, et un bouton dessine la carte d'une vie déjà commencée. Test : « Tester le temps et les lieux ».

## 3.3.2 — 25 décembre 2026 : corrections du test de la garde-robe (Julian)

- « Confortable » était lu comme « table » : les habits confortables partaient sur la table de nuit et perdaient leur confort. Poids, durées et présence écrits sans leur étiquette sont maintenant lus.
- Le même costume ne compte plus deux fois. Au départ, le héros est toujours habillé, et le début du récit montre ce qu'il porte vraiment.
- L'allure est jugée par la personne qui est là, plus par une absente. Sans être habillé, on ne fait pas bonne impression, et être vu ainsi gêne.
- Se rendre à un rendez-vous et arriver après l'heure : le récit fait sentir le retard.
- Dormir ne change plus la position face à un suivi. Les secrets des proches et les bouts de modèle (« sans suite ») ne s'affichent plus.

## 3.3.1 — 25 décembre 2026 : le corps n'attend pas la permission

- Un suivi peut avoir un acte que le corps fait **malgré soi** (pleurer, rougir, trembler). Il arrive alors sans décision, au dé, d'autant plus souvent que le degré est haut. Il soulage, et ne pèse que si le héros lutte ou se cache. Fumer ou mentir reste une décision, ou une volonté vaincue.
- Sans suivi, une émotion forte ou un moral très bas provoque parfois une réaction du corps, brève et sans explication.

## 3.3.0 — 25 décembre 2026 : le corps habillé

- **Garde-robe** : chaque vêtement, bijou ou accessoire dit ce qu'il couvre, sous quoi il se met, ce qu'on sent dedans, son allure, son poids, ce qu'il empêche et ce qu'il découvre quand on bouge. Aucune liste dans l'app : l'IA ou le joueur écrit chaque chose.
- **Ce qu'on voit, ce qu'on cache** : tatouage, cicatrice ou piercing sous un vêtement n'existe pour personne. Une marque dont on a honte pèse dès qu'on peut la voir.
- **Confort** : une gêne grandit tant qu'on garde la pièce, et l'enlever soulage.
- **Se préparer prend du temps** : on choisit dans « Ce que je porte », l'app compte les minutes. Tenues gardées, coiffure et autres soins qui tiennent quelques heures.
- **Une raison de s'habiller** : tenue idéale ou déplacée selon le lieu, et goûts cachés de chacun ; les deux comptent au dé. On peut choisir à qui faire bonne impression.
- **Affaires** : sur soi, en main, en poche, dans le sac, dans un meuble, par terre, oubliées ailleurs. Ce qui est resté ailleurs ne sert pas. Poids, mains prises, désordre.
- Corrigé d'après le test de la 3.2.0 : personne ne cède sur un mot mal lu, une scène ne se répète plus mot pour mot, se mettre au lit n'est plus une nuit de sommeil, « le capitaine » n'est plus une rencontre, un élan raté vers quelqu'un blesse moins, le secret d'un proche recopié au mauvais endroit reste caché.

## 3.2.0 — 25 décembre 2026 : le confort

- **Ma partie** : enregistrer sa partie dans un fichier, l'ouvrir ailleurs. Le fichier est vérifié en entier avant de remplacer quoi que ce soit.
- **Téléphone** : l'heure et le moral restent visibles en haut, les boutons sont assez grands pour le doigt, la saisie ne fait plus zoomer la page.
- « Recommencer la partie » quitte les outils d'essai.

## 3.1.0 — 25 décembre 2026 : des gens qui comptent

- **Chacun garde en mémoire ce que tu lui as fait**, en bien ou en mal, dès le tour même. Un même geste répété ne rapporte rien ; une petite froideur passe en trois jours, une vraie rancune demande plus.
- Ce que quelqu'un garde de toi change son ton dans le récit, et la difficulté d'obtenir quelque chose de lui (deux points au dé, dans un sens ou dans l'autre).
- **Rencontres** : quelqu'un de nommé qui parle ou agit avec toi rejoint « Les gens ». Le jeu provoque parfois une rencontre. Tu peux aussi ajouter ou retirer quelqu'un.
- Une attente tenue ou manquée compte pour la personne qu'elle nomme.
- La nuit, l'avis des deux personnes avec qui il s'est passé le plus de choses est réécrit, au lieu d'une au hasard.

## 3.0.0 — 25 décembre 2026

Première version numérotée. Ce que le jeu contient :

- un tour complet : comprendre, trancher au dé, raconter, relever, appliquer ;
- une vie entière tirée d'une phrase, dont la fiche se corrige ;
- les suivis : besoins, habitudes, regard sur soi, avec une position (lutter, assumer, ignorer, cacher) ;
- la vie qui continue : chaque nuit, des attentes nées de ce qui a été vécu, un but par petits pas, une mémoire datée ;
- le récit à la première personne ;
- quatre tests automatiques.

Nouveau depuis la dernière livraison sans numéro :

- **Trait caché** : ce qui le nourrit se remarque aussi. « Quelque chose me fait du bien » apparaît, sans nom, et peut être deviné comme ce qui pèse.
- **Corps** : une douleur déjà connue n'occupe plus chaque scène. Une blessure grave jamais montrée amène, la nuit suivante, une occasion de se faire soigner.
- **Sommeil** : une nuit compte même si le conteur n'a pas raconté le réveil.
- **Fiche** : le secret d'un proche rangé au mauvais endroit n'est plus lisible par le joueur.
- **Relevés** : retirer sa main n'est pas un geste d'affection ; la récolte faite pour un autre n'entre pas dans les affaires.
