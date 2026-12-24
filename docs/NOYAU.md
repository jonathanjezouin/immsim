# Noyau du jeu

Page de référence : ce que le jeu doit faire vivre, et les règles qui en découlent. Un système, un écran ou une
donnée qui n'y sert pas peut être simplifié ou retiré. Elle remplace l'ancienne charte (`docs/CHARTER.md`, dans l'historique git).

Rien de ce qui suit n'est encore codé, sauf mention contraire (« Écart avec la 2.25.0 »).

## 1. Ce que le jeu fait vivre

Le joueur entre dans un personnage et partage ses joies, ses peines et ses choix, dans l'univers qu'il veut.

**Vouloir ne suffit pas.** Un homme obèse ne devient pas sportif parce qu'il l'a décidé ; un serf ne part pas faire
fortune parce que son seigneur l'agace. Le corps et l'esprit sont pris dans des nécessités dont on s'affranchit
difficilement, et le quotidien (une veste qui gratte, un bus bondé) use les forces qu'il faudrait pour changer.

Après deux heures, le joueur doit se dire : *« j'ai surmonté ça, mais entre-temps un nouveau problème est arrivé ; je dois
le résoudre avant d'aller vers mon but »*. Ce but peut être connu (fortune, gloire, sainteté) ou se découvrir en vivant.

**L'IA raconte ; l'application se souvient, compte et tranche.**

## 2. Les sept notions

Elles valent dans tout univers. Seul leur contenu change.

| Notion | Ce que c'est | Exemples |
|---|---|---|
| **Condition** | ce qu'est la vie du héros aujourd'hui ; un équilibre tenu par des forces | obèse, serf, vampire, endetté |
| **Nécessité** | revient toujours, ne se supprime pas ; on la satisfait, la reporte ou la trompe, et la reporter coûte plus cher | dormir, manger, boire du sang, être à l'office |
| **Attache** | une force qui maintient la condition ; elle peut céder | la honte, une dette, une mère, l'orgueil |
| **Prise** | ce qui permet d'agir sur une attache | un allié, un savoir, de l'argent, une occasion, une habitude |
| **Marge** | ce qui reste au héros quand le quotidien s'est servi | le soir, Marc n'en a plus |
| **Effort** | ce qu'une tentative, ou une résistance, prend sur la marge | courir, avouer, refuser une part |
| **Cap** | le but lointain, connu ou à découvrir | courir avec sa fille |

Une attache a :
- une **source** : corps, esprit, lien, loi, matière ou croyance ;
- un **poids** ;
- un **service rendu** : ce qu'elle apporte au héros. C'est la donnée la plus importante : sans elle, pas de dilemme ;
- un **point faible** ;
- une **visibilité** : elle peut être cachée, y compris au héros.

## 3. La boucle

> Je bute → je cherche une prise → je paie → l'attache cède → **le service qu'elle rendait manque** → nouveau problème →
> le cap se rapproche ou se précise.

Le nouveau problème naît surtout de la solution du précédent, pas d'un tirage au sort. Un cap inconnu se découvre par ce
que le joueur refuse de lâcher et ce qu'il accepte de payer, à plusieurs reprises.

## 4. Qui décide

**Le joueur décide d'essayer. Les dés disent si le corps et le monde suivent. Les limites claires ne se tirent pas.**

| | Le joueur | Les dés | Le monde |
|---|---|---|---|
| **Action facile** | décide | – | suit |
| **Action limite** (vidé, il va courir) | décide d'essayer | moins il reste de marge, plus c'est dur | fait payer l'échec, plus cher sans marge |
| **Action impossible** (jambes dans le plâtre) | peut essayer | – | bloque, et l'essai a des suites |
| **Tentation d'une attache** | cède ou résiste, toujours maître | – | résister, ou ignorer la tentation, use la marge |
| **Nécessité poussée à l'extrême** | peut lutter | peuvent l'emporter sur lui | l'a annoncé plusieurs fois dans le récit |

- **Aucune fenêtre** ne demande au joueur s'il est sûr : il incarne le personnage, la tentation est la sienne.
- **Un échec n'est jamais raconté comme un renoncement.** « Au bout de 400 mètres, ton genou lâche », jamais « tu préfères rester ».
- **Essayer compte, même raté** : cela use un peu l'attache.
- **La sanction suit la logique du monde** et vise l'acte tenté. Un simple oubli du joueur appelle un rappel.

## 5. Faire sentir le quotidien

- **La gêne revient au mauvais moment** : la veste gratte pendant l'entretien d'embauche.
- **Le corps coupe la parole** : une crampe, un regard qui s'attarde sur une gorge.
- **Le soulagement est un vrai plaisir** : des bottes sèches sont une victoire.
- **Une ou deux gênes par scène**, pas plus.
- **Trois ou quatre attaches importantes à la fois**, et toujours au moins une prise à trouver.
- **La marge se dit en mots** dans le récit ; ce n'est pas une jauge à surveiller.

## 6. Les quatre vies d'épreuve

**Un modèle de données est bon s'il représente ces quatre vies sans cas particulier.**

| | Marc, 41 ans | Perrin, 23 ans | Irène | Sœur Agnès, 34 ans |
|---|---|---|---|---|
| **Condition** | 128 kg, sédentaire | serf | vampire | religieuse cloîtrée |
| **Cap** | courir avec sa fille | faire fortune | rester humaine | devenir sainte |
| **Nécessités** | manger, dormir, travailler | manger, corvées, moisson | sang, fuir le jour | offices, manger, dormir |
| **Gênes** | chemise serrée, bus bondé, genoux | laine mouillée, sabots fendus | gencives, métro bondé, horaires | pieds glacés, bure, bruits de sœur Berthe |
| **Attaches (service rendu)** | la nourriture (console), son rôle de drôle (protège) | le seigneur (protège), la terre (nourrit), sa mère (l'aime) | la soif cédée (rend forte), le secret (protège) | la règle (porte), l'orgueil, caché (donne la force de tenir) |
| **Prises** | la piscine | un colporteur | un collègue attentif | l'abbesse |
| **Nouveau problème** | la nourriture ne fait plus taire les problèmes de son couple | en ville, personne ne répond de lui ; sa mère paie | son seul ami est devenu sa réserve | son cap était en partie de la vanité |

## 7. Écart avec la 2.25.0

| Sujet | Aujourd'hui | Visé |
|---|---|---|
| Effort dur | une fenêtre montre le prix, « Le faire / Renoncer » (`askSimChoice`) | pas de fenêtre, un dé |
| Moral trop bas | seul « Renoncer » est proposé | un dé plus dur, un échec plus cher |
| Action impossible | bloquée, sans aucun coût | bloquée, avec des suites |
| Quand lancer le dé | surtout si l'IA juge l'action risquée | aussi quand l'effort approche de la marge |
| Attaches | seul le combat contre un trait y ressemble ; le trait vaincu ne laisse pas de manque | toute attache, avec son service |
| Moral | porte à la fois l'humeur et la capacité d'agir | deux choses distinctes : on peut être heureux et épuisé |

## 8. À trancher

1. **D'où viennent les attaches ?** Piste : l'IA en propose trois ou quatre au début, dont une cachée, d'après le
   personnage décrit ; l'application les suit ensuite.
2. **Comment calculer la marge** sans recréer une jauge à surveiller ?
3. **Que deviennent les traits ?** Piste : un défaut combattu est une attache de source « esprit ».
