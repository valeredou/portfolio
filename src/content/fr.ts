// Le français fait foi : sa structure définit ce que chaque traduction doit contenir (voir index.ts).
export const fr = {
  title: "Valère Douillé, développeur front-end freelance",
  job: "Développeur front-end freelance.",
  tagline: "Des interfaces qui ont du relief.",
  skipLink: "Aller au contenu",
  mainNav: "Navigation principale",
  // `id` sert d'ancre (/fr#projets) et, pour les projets, de segment d'adresse (/fr/projets/stamina).
  sections: {
    projects: { id: "projets", title: "Projets" },
    path: { id: "parcours", title: "Parcours" },
    contact: { id: "contact", title: "Contact" },
  },
  projects: {
    "mobility-business": {
      name: "Mobility Business",
      teaser: "Le portail de mobilité des entreprises, pour TotalEnergies",
      context: "TotalEnergies, depuis décembre 2024",
      summary:
        "Le portail où les entreprises gèrent leurs cartes, leurs badges et leur flotte, et suivent leurs dépenses de mobilité.",
      work: [
        "Refonte du parcours de commande de cartes, avec une bibliothèque de génération de formulaires.",
        "Champ de recherche accessible pour le Design System, entièrement utilisable au clavier.",
        "Refonte de la facturation et des exports de transactions.",
        "Mises en ligne progressives, tests automatisés et suivi en production.",
      ],
      role: "Frontend Software Engineer, freelance",
    },
    stamina: {
      name: "Stamina",
      teaser: "Courir entre amis dans un monde en 3D",
      context: "Projet personnel, en cours",
      summary:
        "Une application iOS de course à pied où des amis s'affrontent, seuls ou en groupe, dans un monde en 3D.",
      work: [
        "Un objectif de sorties par semaine, un classement entre amis et des invitations par lien.",
        "Un coureur en 3D, préparé dans Blender et affiché sur le téléphone avec React Three Fiber.",
        "Un vrai parcours le long de la Seine, généré à partir des données d'OpenStreetMap.",
        "Un flux de travail assisté par IA pour cadrer et documenter chaque fonctionnalité.",
      ],
      role: "Conception et développement",
      screens: {
        seine: "Le coureur en 3D, vu de dos, sur une piste bordée d'arbres le long de la Seine",
        home: "L'accueil : deux sorties faites sur les trois de la semaine, et le bilan de la semaine passée",
        leaderboard:
          "Le classement de la semaine entre six amis, avec les sorties et les kilomètres",
      },
      screensNote: "Application en développement, avec des données d'exemple. Carte :",
    },
    reconomia: {
      name: "Reconomia",
      teaser: "Deux applis mobiles",
      context: "Groupe Boulanger, février à août 2024",
      summary:
        "Deux applications mobiles pour la startup du groupe Boulanger qui redonne une seconde vie à l'électroménager, de l'évaluation en entrepôt au reconditionnement.",
      work: [
        "Artisan, pour gérer le reconditionnement : architecture conçue à partir des maquettes Figma, puis application développée de zéro.",
        "Dans Artisan aussi : authentification avec Keycloak, services API, composants réutilisables et interfaces animées.",
        "Qualification, pour évaluer les produits en entrepôt : refonte de la gestion d'état et intégration des données tout au long du parcours.",
        "Scan de QR code pour identifier le produit à évaluer.",
      ],
      role: "Développeur front-end, freelance",
      url: "https://www.reconomia.com/",
    },
    "e-survey": {
      name: "e-survey",
      teaser: "Créer ses enquêtes",
      context: "MIS Group, environ deux ans",
      summary:
        "Une plateforme d'études de marché pour créer des enquêtes sur mesure, les proposer à un panel de répondants et suivre les réponses.",
      work: [
        "Interface de conception d'enquêtes en React, avec 15 types de questions. J'en étais le seul développeur front-end.",
        "Conception des échanges entre l'interface et l'API REST dédiée.",
        "Suivi des réponses avec gestion automatique des quotas de participation.",
        "Connexion du panel de répondants de MIS Group à la plateforme.",
        "État global avec MobX, authentification et optimisation des composants React pour limiter les rendus inutiles.",
      ],
      role: "Développeur front-end",
      url: "https://www.e-survey.io/fr/",
      imageAlt:
        "L'éditeur de questionnaire d'e-survey : le plan à gauche, les sections et questions à droite",
    },
  },
  projectPage: {
    work: "Ce que j'ai fait",
    role: "Mon rôle",
    tech: "Technologies",
    visit: "Voir le site",
    similar: "Un projet similaire ?",
    close: "Fermer",
  },
  path: [
    {
      dates: "Depuis décembre 2024",
      company: "TotalEnergies, via WayKonect",
      text: "Mobility Business, le portail de mobilité des entreprises",
    },
    {
      dates: "Février à août 2024",
      company: "Groupe Boulanger",
      text: "Reconomia, deux applications mobiles",
    },
    { dates: "2023", company: "Freelance", text: "Je me mets à mon compte, à Lille" },
    {
      dates: "Avant 2023",
      company: "MIS Group",
      text: "Plus de cinq ans, dont environ deux sur e\u2011survey",
    },
  ],
  emailLink: "E-mail",
  cv: { label: "CV (PDF)", href: "/cv/CV-Valere-Douille.pdf" },
  contact: {
    cta: "Parlons de votre projet",
    context: "Freelance, basé à Lille",
    text: "Décrivez-moi votre besoin en quelques lignes, je vous réponds par e-mail.",
  },
  credits: { models: "Modèles 3D :", by: "par", and: "et", changes: "allégés, licence" },
} as const;
