# Version minimale

La plus petite version jouable de `docs/NOYAU.md`. Elle sert à répondre à une question : **a-t-on envie de continuer après une heure ?**
Tous les chiffres sont des points de départ.

## 1. Ce qui est dedans, ce qui attend

| Dedans | Attend |
|---|---|
| une vie courte, tirée d'une phrase | vie complète, garde-robe, budget, menus détaillés |
| le tour : j'essaie, le dé tranche, l'IA raconte | dés multiples pour un même enjeu |
| le relevé par questions fermées | monde qui bouge seul, voisinages, rumeurs |
| le moral en lignes, dont une sans nom | sentiments complets des autres, trait qui naît ou meurt |
| l'heure, et la nuit qui range | résumé de plusieurs semaines |

C'est une **page à part** : l'application actuelle n'est pas modifiée.

## 2. Le départ

Le joueur écrit une phrase. L'IA propose une vie, dans un format imposé :

- **qui** : nom, âge, lieu, époque, un but, trois traits connus, un détail contre le cliché ;
- **quatre attentes** : au moins une aujourd'hui à heure fixe, une du corps, une d'un proche ;
- **six objets**, dont deux qui gênent ou aident le corps ;
- **trois personnes** : ce que chacune veut du héros, ce qu'elle éprouve pour lui (une ligne) ;
- **deux lois** du lieu.

L'application tire en secret **un trait ignoré** dans la liste du chapitre 6 (jamais un trait connu, ni son contraire). Le joueur lit sa vie,
garde ou recommence. La première scène s'ouvre une heure avant la première attente à heure fixe.

## 3. Une ligne

Tout ce qui est en cours est une ligne :

| Champ | Exemple |
|---|---|
| **de qui, envers qui** | Éric, envers le club |
| **quoi** | tu caches ta cheville |
| **poids** : un peu 3, nettement 7, beaucoup 12, en plus ou en moins | −7 |
| **façon de vivre** : s'efface, monte, tient, dort | tient |
| **fin** : heure, ou question fermée | « A-t-il dit qu'il avait mal ? » |
| **visible** : en clair, sans nom, ou non | en clair |
| **origine** | la phrase du récit |

**Six modèles de questions** suffisent, remplis à la naissance de la ligne :

| Ligne | Question |
|---|---|
| attente | le héros a-t-il fait [chose] ? |
| promesse | a-t-il tenu [promesse] ? |
| secret | [personne] a-t-elle appris [fait] ? |
| tort causé | a-t-il présenté des excuses à [personne] ? *(apaise, n'efface pas)* |
| besoin du corps | a-t-il [mangé, dormi…] ? |
| gêne | a-t-il encore [objet, douleur] sur lui ? |

## 4. Le tour

1. **Comprendre** (IA). Le texte du joueur devient : but, manière, durée, difficulté (facile, limite, dur, très dur, impossible), ou « question »,
   ou « incompréhensible ». Si la manière manque et qu'elle compte, le récit s'arrête au seuil.
2. **Trancher** (application). Facile : réussi. Impossible : bloqué, avec des suites. Sinon un d20 contre 8, 12 ou 16 :
   - moral sous 30 : +2 ; au-dessus de 70 : −2 ;
   - une ligne du corps « nettement » ou plus qui gêne l'acte : +2 ;
   - un trait connu : 2 dans un sens ou dans l'autre ; un objet : 1.

   Résultat : réussi, réussi de justesse (0 à 2 au-dessus), raté, désastre (1 au dé).
3. **Raconter** (IA). Elle reçoit le résultat, les lignes à portée, au plus un comportement dû au trait ignoré, **jamais sa cause**.
   Elle nomme qui agit, ne décide ni des pensées ni des choix du héros, et peut finir sans question.
4. **Relever** (IA). Elle répond aux questions des lignes à portée (dix au plus) : oui, en partie ou non, par qui, citation. Plus deux lignes libres.
5. **Appliquer** (application). Une citation absente du récit annule la réponse. « Oui » ferme la ligne, « en partie » la réduit d'un cran.
   Puis l'heure avance et les lignes vivent.

Trois appels à l'IA par tour. Si l'un d'eux échoue, le tour reste jouable : le relevé manqué est refait avec le suivant.

**Une erreur de relevé doit rester sans gravité** :
- avant de fermer une ligne « beaucoup » ou un secret, une seconde lecture ne pose que cette question ; en cas de désaccord, rien ne change ;
- une ligne libre ne touche ni au moral ni aux attentes : c'est un souvenir, que la nuit efface s'il ne resert pas ;
- le joueur peut signaler une ligne visible qui se trompe.

**Refaire le texte** est permis : même dé, mêmes conséquences, autres mots. **Annuler un tour** ne l'est pas.

## 5. Le moral et la nuit

- **Moral = 50 + la somme des lignes visibles ou sans nom**, entre 0 et 100. 
- **S'efface** : divisée par deux toutes les 6 heures (un peu), 24 heures (nettement), 72 heures (beaucoup).
- **Monte** : un cran à chaque délai manqué, propre à la ligne.
- **Tient** : ne bouge pas. **Dort** : ne pèse rien, et revient quand la même personne ou le même lieu revient.
- **La nuit** : les lignes à moins de 1 disparaissent ; trois petites lignes sur une même personne n'en font plus qu'une.

## 6. La ligne sans nom

| Trait ignoré | Il pèse quand le héros… | Il s'apaise quand il… |
|---|---|---|
| loyal | cache quelque chose aux siens | l'avoue |
| fier | reçoit une aide qu'il n'a pas demandée | rend ce qu'il a reçu |
| besoin d'être utile | refuse un service | aide quelqu'un |
| peur d'être quitté | voit un proche prendre ses distances | obtient un signe de lui |
| ne supporte pas l'injustice | y assiste et se tait | prend parti |
| besoin de solitude | reste des heures avec du monde | s'isole |
| jaloux | entend louer quelqu'un devant lui | est reconnu à son tour |
| besoin de finir | laisse une tâche à moitié | la termine |

Chaque tour, le relevé pose la question de la deuxième colonne, puis de la troisième.

1. **Première fois** : « Quelque chose te pèse, −7, depuis 9 h 30 ».
2. **Deuxième fois** : la ligne ajoute la circonstance (« quand tu es avec Priya »).
3. **Le joueur touche la ligne** et choisit parmi quatre causes, une vraie et trois tirées de la liste. Faux : la ligne reste, et il faut attendre qu'elle revienne.
4. **Juste** : elle prend son nom, perd un cran, et le trait rejoint ceux que le héros connaît.

## 7. L'écran

- **En haut** : jour, heure, lieu.
- **Au centre** : le récit, puis le champ de texte.
- **En dessous** : le moral et ses lignes, les plus lourdes d'abord, cinq au plus, le reste replié.
- **Un seul tiroir, « Ma vie »** : qui je suis, ce qu'on attend de moi, ce que j'ai, les gens. Il montre ce que le héros sait, pas le vrai.

Ni le dé, ni le seuil ne s'affichent. Un mode d'essai montre tout, pour nous.

## 8. Construire, puis juger

1. **Le relevé seul**, avec l'IA de Perchance, sur les scènes déjà corrigées. *On s'arrête là si moins de 9 réponses sur 10 sont justes.* **Fait : 126 sur 128.**
2. **Le tour complet** avec Éric, écrit à la main. **Construit : `partie/`**, à essayer sur Perchance. Écarts avec cette page : la partie se
   sauvegarde dans le navigateur ; *perfectionniste* étant connu, « besoin de finir » n'est pas tiré ; un moment sur trois environ amène une petite
   gêne, un petit plaisir ou une occasion de toucher un trait (le trait caché ou un autre, pour ne pas le trahir) ; un acte est gêné ou aidé de 2, objet ou trait.
   **Première partie réelle (5 tours, 24 décembre)** : le match n'a jamais commencé, arrêté deux fois au seuil alors que
   la manière était donnée ; aucun dé lancé ; un appel jamais passé compté comme fait ; Priya « savait » ce qu'Éric n'avait pas dit ; les mêmes
   personnes et sensations à chaque scène. D'où ces règles : un seul arrêt au seuil par rendez-vous, au coup d'envoi, et jamais si la
   manière est déjà dite ; une seule action par tour, la suivante revient dans le champ ; un appel commencé n'est pas un appel
   passé ; l'app dit au conteur ce que personne ne sait, les mots usés et les gens trop vus ; les petits détails viennent d'une
   liste ; plus de ligne libre au relevé ; un geste absurde mais faisable se joue.
   **Règles et vies séparées** : une vie est une fiche de données (`LIVES`), les règles ne nomment plus personne, un test le vérifie.
   Deux vies : Éric et Anselme. Le corps qui glisse, les secrets, les rendez-vous et les gestes du monde (équipe affichée, gendarmes)
   suivent les mêmes règles. La fiche est la forme que l'étape 3 devra produire à partir d'une phrase.
   **Le corps et l'humeur peuvent réagir d'eux-mêmes** (un léger soulagement) : le joueur est la conscience, pas le corps. Restent
   interdits : décider, parler ou penser en mots à sa place.
   **Première partie d'Anselme (7 tours)** : un saut d'un jour en sciant du bois et aucun petit évènement, car les dates d'avant 1970
   sont des nombres négatifs ; un relevé coupé après deux réponses sur dix ; aucun dé, tout jugé « facile ». D'où : les questions
   sans réponse sont reposées une fois ; mentir, convaincre ou plaire à qui se méfie se joue au dé ; les paroles du héros ne prouvent
   rien sur les autres ; une même personne qui le voit ne compte qu'une fois ; deux minutes dans la neige n'abîment pas le pied.
   **Test automatique** (Outils d'essai) : une IA joue le joueur, Éric puis Anselme, 20 tours chacun, une consigne par tour (mentir,
   deux actions, absurde, sans aucun sens, nuit…). Elle ne voit que ce que voit un joueur. Il mesure la mécanique, pas l'envie de continuer.
   **Premier test automatique (29 tours joués)** : 0 relevé manqué, 0 lecture ratée, 17 dés, 13 à 20 s par tour en moyenne. Mais un moral
   tombé à 9, aider une voisine jugé « dur », Moore qui diagnostique une entorse, un appel fait et compté manqué, une menace prise pour
   une promesse. D'où : le corps qui souffre ne compte qu'une fois dans le dé, et les gênes ne s'empilent plus ; un mauvais moral
   n'alourdit plus chaque ennui (la règle du cran de plus sous 30 est retirée) ; seul qui s'y connaît juge du corps ; l'attente visée est
   relue si la lecture la nie ; **les objets suivent l'histoire** (reçus, changés, partis). Reste à voir avec la vraie IA : une nuit, les gendarmes.
   **Deuxième test automatique (37 tours)** : 5 tours sur 18 puis 5 sur 19 au dé, 0 relevé manqué. Corrigé : un objet perdait son nom
   quand son état changeait ; promesse seulement si le joueur la dit, pour plus tard ; des gens encore là au milieu de la nuit ; la nuit
   va jusqu'au matin ; un récit coupé finit à sa dernière phrase ; une question au jeu glissée dans une action a sa propre réponse.
   **Étape 3 construite, à essayer** : « + Nouvelle vie… ». L'IA remplit en trois fois une fiche de lignes « CLÉ : valeur », puis écrit
   le début ; l'app en fait une vie, avec une valeur de repli pour tout ce qui n'est pas indispensable. Le joueur peut relire et corriger la même fiche.
   Un monde sans notre calendrier compte ses jours. Test : « Tester la création de vies », quatre phrases, 5 tours chacune.
   **Test de création (4 vies, 20 tours)** : 4 fiches sur 4, en 28 à 37 s, 0 relevé manqué. Défauts : l'IA écrit une seule ligne quand on lui en demande
   « deux » entre parenthèses (corps suivi dans 1 vie sur 4, un évènement au lieu de deux) ; elle saute des cases ; elle recopie les heures
   d'exemple. Corrigé : chaque ligne attendue est écrite dans la demande, les cases se lisent à leur contenu, l'app tire les heures des évènements
   et les initiales. L'heure du coucher suit le métier. L'argent change sur place. Le récit ne recopie plus la phrase du joueur et change de sens à chaque scène.
   Limite connue : passé les cinq jours de la fiche, plus rien de nouveau n'attend le héros, et le but n'a pas de règle.
3. **La vie tirée d'une phrase.**

Puis une heure de jeu avec trois vies : Éric, une vie sans routine (Anselme), une vie d'un autre monde (Ysolde).

| Question | Bon signe |
|---|---|
| A-t-on envie de continuer ? | oui, sans se forcer |
| Un problème résolu en a-t-il amené un autre ? | au moins une fois par heure |
| A-t-on remarqué la ligne sans nom ? | oui, et cherché sa cause |
| Le jeu a-t-il parlé à la place du joueur ? | jamais |
| Y a-t-il eu un moment calme agréable ? | au moins un |
| L'attente entre deux tours gêne-t-elle ? | non |

Si la première réponse est non, on revient au noyau avant d'ajouter quoi que ce soit.

## Les suivis (construits, à essayer sur Perchance)

Un **trait** dit qui est le héros, un **suivi** dit où il en est, une **position** dit comment il le vit. Les règles ne connaissent aucun exemple :
un suivi est une ligne de données, écrite par le joueur ou proposée par l'IA, toujours corrigeable.

`SUIVI`, `DEGRÉS` (quatre), `CÈDE`, `AGGRAVE`, `APAISE`, `RYTHME` (heures ou jamais), `POSITION` (ignore, assume ou lutte, et cache) : une ligne chacun.

- **Trois au plus.** Ajoutés dans la fiche (`SUIVI :`) ou en cours de partie. Si l'IA juge que ce n'est qu'une façon d'être, cela devient un trait ; si c'est trop vague, elle pose une question.
- **Le degré** monte avec les heures (rythme) ou avec ce qui l'aggrave, baisse avec ce qui l'apaise ; l'acte le ramène à zéro. Il pèse sur le moral.
- **Résister** au degré 2 ou 3 demande un dé de volonté (8, puis 12), à part de l'action en cours. Raté : le héros cède. En lutte, au degré 3, deux heures ou plus sans y penser font céder une fois sur trois.
- **Lutter** : plus dur trois jours, puis de moins en moins. Fierté chaque jour tenu ; honte à la rechute, selon la durée tenue et si quelqu'un le sait ;
  la moitié du chemin reste. Au bout de quatorze jours, le suivi disparaît.
- **La honte vient de la position, pas du fait** : sans acte où céder, ce qui aggrave ne fait honte qu'à qui lutte ou se cache. S'accepter soulage.
- **Une habitude naît en silence** : après 3 à 6 fois (jamais pour quatre personnes sur dix), huit heures sans elle font apparaître « Quelque chose te manque ». Trouver quoi en fait un suivi.
- **Apparence et corps** : jamais de chiffre, de poids à perdre ni de conseil.
- **Trait caché écrit par le joueur** : ligne facultative de la fiche, `CACHÉ : nom | cause | ce qui le touche | ce qui l'apaise`.

Après chaque scène, une lecture de plus par l'IA quand il y a un suivi. Test : « Tester les suivis », trois vies, 7 à 9 tours chacune.

**Premier test des suivis (25 tours) : raté, à refaire.** L'IA écrivait les cases d'un suivi sans leurs étiquettes et l'app les jetait : aucun suivi n'a tourné.
Seule l'habitude naissante a marché (« Quelque chose te manque » après trois cigarettes, bien nommé). Corrigé : une ligne par champ, lecture à
défaut d'étiquettes, nouvelle demande si le suivi est incomplet ; proches et attentes lus même avec des virgules ; position et résistance prouvées par les mots
du joueur ; volonté séparée du résultat de l'action ; relire ses fiches n'emmène plus au rendez-vous du lendemain ; dormir n'use plus le corps ;
le souci de corps n'est jamais une question d'apparence.

**Deuxième test des suivis (25 tours) : réussi pour l'essentiel.** Manque qui monte pendant le service, volonté ratée (6 contre 12), cigarette, aveu à un collègue,
volonté réussie au réveil ; un « je peux vivre avec » compris comme une acceptation. Corrigé : l'IA mettait le nom du héros à la place du suivi, un regard comptait
comme un geste d'amitié, l'argent baissait sans achat, « jusqu'au lendemain matin » s'arrêtait à minuit, un travail fait la veille ne comptait pas.

## La vie qui continue (construite, à essayer sur Perchance)

Après une nuit (trois heures de sommeil ou plus), ou quand moins de deux choses attendent le héros, l'IA relit ce qui a été vécu et écrit la suite. Au plus une fois toutes les dix heures de jeu.

- **Une conséquence** de ce qui a été fait, manqué ou promis, **une obligation** qui tombe mal, **un pas vers le but** s'il n'y en a plus de prévu.
- **Un évènement caché**, avec une bonne et une mauvaise issue, tirée au dé le moment venu.
- **Un lien** : ce qu'une personne pense maintenant du héros. Le conteur le sait, le joueur ne le voit pas.
- **Une mémoire** : quatre à six phrases sur ce qui compte depuis le début, réécrites à chaque fois, données à toutes les demandes suivantes et visibles dans « Ma vie ».
- **Le but** demande six à neuf pas, puis un dernier. Le joueur ne connaît pas ce nombre. Un pas n'est jamais facile (« limite » au moins), et ne compte que fait en entier.
  Le joueur peut changer de but dans « Ma vie ».
- **Moral sous 35** : une des nouvelles attentes doit être un appui.
- **Si l'IA échoue**, la partie continue et une nouvelle demande part au tour suivant, une heure de jeu plus tard au moins.

Test : « Tester quatre jours de vie », une vie, 20 tours.

**Premier test de quatre jours (20 tours, 19 s par tour en moyenne) : la suite naît bien du vécu, mais le but n'avançait pas.** Flora rudoie sa petite sœur ; au matin, le jeu lui demande de s'excuser, et elle le fait.
Le but restait à zéro : l'IA collait « , vers le but » au nom de l'attente, et une lettre écrite trois fois restait « en partie ». Corrigé :

- Les marques collées au nom sont lues. Une heure nue parmi des « avant » est un rendez-vous.
- Une tâche visée et réussie est racontée jusqu'à sa fin ; deux passages « en partie » valent un tout.
- Une attente qui répète une autre avec d'autres mots est écartée.
- Une parole suivie d'une longue occupation fait un seul tour : le test ne durait que deux jours au lieu de quatre.
- Le réveil suit l'heure du coucher (huit heures après). Un évènement attend le réveil.
- Dormir et manger ne comptent plus comme des habitudes ; un sourire ou un regard n'est pas un geste.
- La mémoire dit ce qui s'est passé, pas ce que la fiche dit déjà.

## Le récit à la première personne

Demande du joueur : c'est le héros qui raconte, « je ». Cela vaut pour le récit, les débuts, les lignes du moral, les attentes et les réponses du jeu. Les boutons et les messages de l'interface continuent de dire « tu ».
« Je » dit ce qu'il fait, perçoit et sent ; il n'ajoute ni décision ni pensée, et ne sait pas ce que les autres cachent. Une phrase du joueur recopiée en tête du récit est retirée.

**Deuxième test de quatre jours (23 tours, 20 s par tour) : le « je » tient, le but est resté à zéro et le moral est tombé à 18.** Corrigé :

- **But** : la compréhension ne voyait que les attentes des vingt prochaines heures, donc jamais un pas à trois jours. Il est maintenant toujours montré, et reconnu à ses mots dans l'enjeu.
- **Céder** : sept fois sur sept, c'est le conteur qui avait fait craquer l'héroïne. Seuls le joueur (ligne CÈDE, avec ses mots) ou un dé de volonté raté font céder. Résister avec succès fait redescendre l'envie d'un degré.
- **Repos imposé** : la ligne pèse moins, la blessure elle-même pesant déjà.
- **Annoncé pour après** : le conteur ne reçoit plus cette partie du texte ; il la racontait, puis elle était rejouée.
- **Nuit** : se coucher moins de quatre heures avant l'heure habituelle, c'est commencer sa nuit.
- **Mémoire** : chaque nuit ajoute deux ou trois phrases datées, au lieu de tout réécrire (3 500 signes au plus, les plus vieilles partent).
- **Suite** : la conséquence part d'un angle tiré au sort, et ce qui vient d'être fait n'est pas redemandé.

**Troisième test de quatre jours (25 tours, 15 s par tour) : réussi pour l'essentiel.** Deux pas vers le but (écrire la lettre, puis la poster), aucun « cédé » sans décision du joueur,
moral entre 26 et 57. Une vraie chaîne : le frère rapporte un objet trouvé, l'héroïne le casse en le nettoyant (dé 1), il lui en veut. Corrigé :

- **Sommeil** : l'héroïne dormait vingt heures dès 8 h du matin. Loin de l'heure du coucher, le corps se réveille : deux heures s'il est reposé, huit s'il est épuisé.
- **« Le reste de la journée »** va jusqu'au soir, deux heures avant le coucher, au lieu d'une durée devinée.
- **Coupures** : quand un rendez-vous ou un évènement arrête l'action, le conteur sait combien de temps a passé. Il racontait une journée ou une nuit entière pour vingt minutes.
- **Répliques** du joueur redites plus loin dans le récit : retirées.
- **Liens** : l'avis qui change n'est pas deux fois de suite celui de la même personne.
- **Relevé** : les suivis sont lus en même temps que le reste, sinon l'un après l'autre.

**Quatrième test de quatre jours (26 tours, 16 s par tour) : quatre vraies journées**, deux pas vers le but, moral entre 24 et 61. Une cousine rabrouée au réveil devient le lendemain une attente
(« justifier mon arrogance »), et les excuses, ratées au dé, ne l'adoucissent pas. Le trait « besoin d'être utile » n'a jamais été touché : l'héroïne aidait tout le monde. Ce qui nourrit le trait se remarque donc aussi.
La suite des corrections est dans `docs/VERSIONS.md`.

## La suite, décidée avec le joueur

- **Une tranche de vie** de quelques jours, semaines ou mois : pas de vie longue ni de saut d'années.
- Fait : les gens qui se souviennent et les rencontres (3.1), la sauvegarde en fichier et le téléphone (3.2). Le détail est dans `docs/VERSIONS.md`.
- Fait : la garde-robe, ce qu'on montre et cache, l'allure, le sac et l'encombrement (3.3).

Le fil commun de ce qui suit : **chaque système n'existe que s'il se ressent**, comme un besoin, une gêne, un empêchement ou une fierté, dans la psyché ou dans le corps. Un chiffre que le héros ne sentirait pas n'a pas sa place. Toujours générique : l'app connaît des règles, jamais une liste de vêtements, de métiers ou de lieux.

1. **3.4, le temps et les lieux (fait)** : un emploi du temps lisible (rendez-vous, obligations qui reviennent, promesses, échéances), des lieux avec leurs distances, leurs horaires et ce que coûte le trajet (foule, froid, fatigue). Tout le reste s'appuie dessus : un salaire tombe un jour précis, un trajet use des talons.
2. **3.5, le caractère et l'apparence des gens (fait)** : trois traits, un quatrième honteux et caché, connus chez les proches, à deviner chez les autres ; silhouette, tenue, présence, beauté.
3. **3.6, l'argent et le métier (fait)** : liquide, compte, revenus, charges, dettes et à qui ; une place dans un métier, qu'on peut perdre ou améliorer.
4. **3.7, plusieurs traits cachés tirés d'une liste** (fait) : à la création et en jeu.
5. **3.8, le corps qui change** (fait) : corpulence, musculature, forme, lentement et par ce qu'on vit. Des mots, pas des chiffres imposés ; aucun conseil, aucun objectif de poids proposé par le jeu, et rien de tel pour un héros mineur.
6. **3.9, les compétences** (fait) : nées de ce qu'on fait, elles progressent par la pratique et rouillent ; le joueur peut créer les siennes.
7. **3.10, l'écran refait** (fait) : pensé depuis le parcours du joueur (choisir une vie, vivre un tour, voir ce qu'il a changé, consulter sa vie). Rien n'est caché, sauf ce qui l'est exprès : traits cachés, secrets des gens, évènements qui se préparent, nombre de pas jusqu'au but. Le code est découpé par sujet dans `partie/src/`.
