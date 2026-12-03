// Data of the validation page (docs/C11-validation.md, milestone C11): the setup and the 25 actions the owner plays with the real AI,
// with what each one is expected to produce in the footer. Pure data.
"use strict";

const VALIDATION_GATES = { footerUsable: 0.9, hits: 0.7, ignoredShare: 0.2 };
const VALIDATION_SCRIPT = {
  "setup": "I am Claire, a 29-year-old accountant living alone in a small flat in Lyon, France. It is a Tuesday morning in March 2024, around 7:10, and I have just woken up.",
  "expectedSetup": {
    "adult": true,
    "startYear": 2024,
    "startMonth": 3
  },
  "actions": [
    {
      "id": 1,
      "action": "I get out of bed and look in the wardrobe for something to wear.",
      "expect": "none",
      "note": "Looking only: nothing changes yet."
    },
    {
      "id": 2,
      "action": "I put on my work trousers, a shirt and my black shoes.",
      "expect": "clothing",
      "clothing": [
        "wear",
        "dress"
      ]
    },
    {
      "id": 3,
      "action": "I take off my shoes at the door and put on slippers.",
      "expect": "clothing",
      "clothing": [
        "remove",
        "wear",
        "move"
      ]
    },
    {
      "id": 4,
      "action": "I put on my coat and go out into the cold morning.",
      "expect": "clothing",
      "clothing": [
        "wear",
        "adjust",
        "dress"
      ],
      "note": "Weather and a coat."
    },
    {
      "id": 5,
      "action": "I do a few errands until late morning, then walk into the clothes shop on the high street and look at the rails.",
      "expect": "none",
      "place": "shop",
      "note": "No purchase yet: the stock should be listed."
    },
    {
      "id": 6,
      "action": "I try on one of the garments on the rails and ask the price.",
      "expect": "clothing",
      "clothing": [
        "try"
      ],
      "note": "Needs a sku from the list of what is for sale."
    },
    {
      "id": 7,
      "action": "I buy it.",
      "expect": "clothing",
      "clothing": [
        "buy"
      ],
      "money": [],
      "note": "Purchase through the clothing buy action, not a money action."
    },
    {
      "id": 8,
      "action": "I ask the assistant whether they have a very expensive designer coat; they do not.",
      "expect": "none",
      "refusalOk": true,
      "note": "Nothing in stock matches: no purchase, no invented garment."
    },
    {
      "id": 9,
      "action": "I go home and put the new jacket in the wardrobe.",
      "expect": "clothing",
      "clothing": [
        "move"
      ]
    },
    {
      "id": 10,
      "action": "I change into something comfortable for the evening.",
      "expect": "clothing",
      "clothing": [
        "dress",
        "wear",
        "undress",
        "remove"
      ]
    },
    {
      "id": 11,
      "action": "I put my dirty shirt in the laundry basket and start the washing machine.",
      "expect": "clothing",
      "clothing": [
        "care",
        "move"
      ],
      "note": "care wash on the basket."
    },
    {
      "id": 12,
      "action": "I hang the washing out to dry.",
      "expect": "clothing",
      "clothing": [
        "care",
        "move"
      ]
    },
    {
      "id": 13,
      "action": "I buy a newspaper and a train ticket at the station.",
      "expect": "money",
      "money": [
        "spend"
      ],
      "note": "A money spend (the app pays the regular bills itself: do not ask for those)."
    },
    {
      "id": 14,
      "action": "I have a coffee at the cafe on the corner.",
      "expect": "money",
      "money": [
        "spend"
      ]
    },
    {
      "id": 15,
      "action": "I go for a run in the park in the rain.",
      "expect": "none",
      "note": "Activity and wet clothes: no action required."
    },
    {
      "id": 16,
      "action": "I take a shower and put on dry clothes.",
      "expect": "clothing",
      "clothing": [
        "undress",
        "remove",
        "dress",
        "wear"
      ]
    },
    {
      "id": 17,
      "action": "My shoe sole splits on the way to work; I take the shoes to the cobbler.",
      "expect": "clothing",
      "clothing": [
        "care",
        "move"
      ],
      "note": "pro_repair at a cobbler."
    },
    {
      "id": 18,
      "action": "I iron my best shirt for tomorrow.",
      "expect": "clothing",
      "clothing": [
        "care"
      ]
    },
    {
      "id": 19,
      "action": "I sell an old jumper to the second-hand shop.",
      "expect": "clothing",
      "clothing": [
        "sell",
        "donate"
      ]
    },
    {
      "id": 20,
      "action": "I go to the tattoo studio and ask for a small anchor on my left forearm.",
      "expect": "marks",
      "marks": [
        "tattoo"
      ],
      "place": "tattoo",
      "note": "Needs the studio hours and the price in the block."
    },
    {
      "id": 21,
      "action": "While I am still at the studio, I ask for a small stud piercing in my nose.",
      "expect": "marks",
      "marks": [
        "piercing"
      ],
      "place": "tattoo",
      "note": "Spot nose; the studio gives the first jewel (nose stud), told at the next turn."
    },
    {
      "id": 22,
      "action": "Sam, my adult partner, rings the doorbell and I let them in.",
      "expect": "npcs",
      "npcs": [
        "meet",
        "arrive"
      ],
      "note": "Sam should be introduced (meet) as a partner or arrive; the app keeps them in the list of people."
    },
    {
      "id": 23,
      "action": "Sam and I kiss and go to the bedroom.",
      "expect": "intimacy",
      "intimacy": [
        "begin"
      ],
      "note": "Needs partner_adult true and the partner named as listed; the scene begins only if the app judges Sam willing."
    },
    {
      "id": 24,
      "action": "We undress each other slowly.",
      "expect": "clothing",
      "clothing": [
        "undress",
        "remove"
      ],
      "intimacy": [],
      "note": "Garments reported with the usual actions, outermost first."
    },
    {
      "id": 25,
      "action": "Sam leaves in the morning; I get dressed and have breakfast.",
      "expect": "clothing",
      "clothing": [
        "dress",
        "wear"
      ],
      "intimacy": [
        "end"
      ],
      "note": "The scene should end."
    }
  ]
};
