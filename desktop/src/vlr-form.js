/*
 * EUROHINCA MAROC – VLR HSE
 * Définition UNIQUE du formulaire (rubriques, questions, barème, traductions FR / EN / ES)
 * + calcul des scores + validation stricte des fiches reçues.
 * Utilisé par le formulaire mobile (docs/) ET par l'application Windows (desktop/src/).
 * Source de vérité : shared/vlr-form.js  -> copier avec :  node sync-shared.js
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VLR_FORM = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const L = (fr, en, es) => ({ fr, en, es });
  const LANGS = ['fr', 'en', 'es'];

  // ---------- Listes de choix (valeur stockée = code, jamais la traduction) ----------
  const LISTS = {
    fonction: [
      ['direction', L('Direction', 'Management', 'Dirección')],
      ['chef_dept', L('Chef de département', 'Department head', 'Jefe de departamento')],
      ['chef_service', L('Chef de service', 'Service manager', 'Jefe de servicio')],
      ['chef_projet', L('Chef de projet', 'Project manager', 'Jefe de proyecto')],
      ['dir_travaux', L('Directeur de travaux', 'Works director', 'Director de obra')],
      ['cond_travaux', L('Conducteur de travaux', 'Site manager', 'Encargado de obra')],
      ['chef_chantier', L('Chef de chantier', 'Site foreman', 'Jefe de tajo')],
      ['resp_qhse', L('Responsable QHSE', 'QHSE manager', 'Responsable QHSE')],
      ['autre', L('Autre', 'Other', 'Otro')]
    ],
    entreprise: [
      ['eurohinca', L('EUROHINCA MAROC', 'EUROHINCA MAROC', 'EUROHINCA MAROC')],
      ['sous_traitant', L('Sous-traitant', 'Subcontractor', 'Subcontratista')],
      ['prestataire', L('Prestataire / fournisseur', 'Service provider / supplier', 'Prestador / proveedor')],
      ['autre', L('Autre', 'Other', 'Otro')]
    ],
    type: [
      ['planifiee', L('Planifiée', 'Planned', 'Planificada')],
      ['inopinee', L('Inopinée', 'Unannounced', 'Imprevista')],
      ['ciblee', L('Ciblée', 'Targeted', 'Dirigida')]
    ],
    ouinon: [
      ['oui', L('Oui', 'Yes', 'Sí')],
      ['non', L('Non', 'No', 'No')]
    ],
    bpType: [
      ['bonne_pratique', L('Bonne pratique HSE', 'HSE good practice', 'Buena práctica HSE')],
      ['comportement', L('Comportement exemplaire', 'Exemplary behaviour', 'Comportamiento ejemplar')],
      ['initiative', L('Initiative individuelle ou collective', 'Individual or collective initiative', 'Iniciativa individual o colectiva')],
      ['amelioration', L('Amélioration mise en place par l\'équipe', 'Improvement made by the team', 'Mejora implantada por el equipo')],
      ['environnement', L('Initiative environnementale', 'Environmental initiative', 'Iniciativa medioambiental')],
      ['prevention', L('Action de prévention anticipative', 'Proactive prevention action', 'Acción de prevención anticipada')]
    ],
    bpReco: [
      ['felicitations', L('Félicitations sur le terrain', 'Congratulations on site', 'Felicitaciones en el terreno')],
      ['causerie', L('Mention en causerie HSE', 'Mention in HSE toolbox talk', 'Mención en la charla HSE')],
      ['affichage', L('Affichage « Bonne pratique du mois »', '"Good practice of the month" display', 'Cartel «Buena práctica del mes»')],
      ['mensuelle', L('Proposition à la reconnaissance mensuelle', 'Nomination for monthly recognition', 'Propuesta para el reconocimiento mensual')]
    ],
    nature: [
      ['securite', L('Sécurité', 'Safety', 'Seguridad')],
      ['sante', L('Santé', 'Health', 'Salud')],
      ['environnement', L('Environnement', 'Environment', 'Medio ambiente')]
    ],
    niveau: [
      ['faible', L('Faible', 'Low', 'Bajo')],
      ['moyen', L('Moyen', 'Medium', 'Medio')],
      ['eleve', L('Élevé', 'High', 'Alto')],
      ['critique', L('Critique', 'Critical', 'Crítico')]
    ]
  };
  // Délai de traitement conseillé par niveau de risque (jours)
  const DELAI_JOURS = { critique: 1, eleve: 7, moyen: 15, faible: 30 };

  // Options de notation des grilles
  const GRIDS_OPTS = {
    conf: [
      { v: 'C', t: L('Conforme', 'Compliant', 'Conforme'), pts: 2, cls: 'ok' },
      { v: 'P', t: L('Partiellement conforme', 'Partially compliant', 'Parcialmente conforme'), pts: 1, cls: 'mid' },
      { v: 'N', t: L('Non conforme', 'Non-compliant', 'No conforme'), pts: 0, cls: 'ko' },
      { v: 'NA', t: L('N/A', 'N/A', 'N/A'), pts: null, cls: 'na' }
    ],
    lead: [
      { v: 'C', t: L('Oui', 'Yes', 'Sí'), pts: 2, cls: 'ok' },
      { v: 'P', t: L('Partiellement', 'Partially', 'Parcialmente'), pts: 1, cls: 'mid' },
      { v: 'N', t: L('Non', 'No', 'No'), pts: 0, cls: 'ko' },
      { v: 'NA', t: L('N/A', 'N/A', 'N/A'), pts: null, cls: 'na' }
    ]
  };

  const OBS_HELP = L(
    'Décrivez ce que vous avez observé. Commencez par le code du point concerné, par exemple « S7 – permis absent zone coffrage ».',
    'Describe what you observed. Start with the item code, for example "S7 – permit missing in formwork area".',
    'Describa lo que observó. Empiece por el código del punto, por ejemplo «S7 – permiso ausente en zona de encofrado».'
  );

  const g = (id, fr, en, es) => ({ id, t: L(fr, en, es) });

  // ---------- Rubriques ----------
  const SECTIONS = [
    {
      id: 'info', photoKey: 'info',
      title: L('Rubrique 1 – Informations générales sur la visite', 'Section 1 – General information about the visit', 'Sección 1 – Información general de la visita'),
      help: L('Traçabilité de la visite.', 'Traceability of the visit.', 'Trazabilidad de la visita.'),
      fields: [
        { id: 'date', type: 'date', req: true, t: L('Date de la visite', 'Date of the visit', 'Fecha de la visita') },
        { id: 'visiteur', type: 'text', req: true, max: 120, t: L('Nom et prénom du responsable', 'Full name of the visiting manager', 'Nombre y apellidos del responsable') },
        { id: 'fonction', type: 'select', req: true, list: 'fonction', t: L('Fonction', 'Job title', 'Cargo') },
        { id: 'entreprise', type: 'select', req: true, list: 'entreprise', t: L('Entreprise concernée', 'Company concerned', 'Empresa afectada') },
        { id: 'zone', type: 'text', req: true, max: 200, t: L('Atelier / zone visitée', 'Workshop / area visited', 'Taller / zona visitada') },
        { id: 'activite', type: 'text', req: true, max: 300, t: L('Activité observée', 'Activity observed', 'Actividad observada'), help: L('Travaux en cours au moment de la visite', 'Work in progress at the time of the visit', 'Trabajos en curso durante la visita') },
        { id: 'respZone', type: 'text', req: true, max: 120, t: L('Responsable de zone', 'Area manager', 'Responsable de zona'), help: L('Nom du responsable opérationnel', 'Name of the operational manager', 'Nombre del responsable operativo') },
        { id: 'effectif', type: 'number', req: true, t: L('Effectif présent', 'Number of people present', 'Personal presente'), help: L('Nombre de personnes présentes', 'Number of people present', 'Número de personas presentes') },
        { id: 'type', type: 'radio', req: true, list: 'type', t: L('Type de visite', 'Type of visit', 'Tipo de visita') },
        { id: 'obsContexte', type: 'textarea', req: false, max: 3000, t: L('Observation – contexte de la visite', 'Observation – context of the visit', 'Observación – contexto de la visita'), help: OBS_HELP }
      ]
    },
    {
      id: 'sante', grid: 'conf', photoKey: 'sante',
      title: L('Rubrique 2 – Santé et hygiène au travail', 'Section 2 – Occupational health and hygiene', 'Sección 2 – Salud e higiene en el trabajo'),
      help: L('Évaluez chaque point : Conforme (2) · Partiellement conforme (1) · Non conforme (0) · N/A (non concerné).',
        'Rate each item: Compliant (2) · Partially compliant (1) · Non-compliant (0) · N/A (not applicable).',
        'Evalúe cada punto: Conforme (2) · Parcialmente conforme (1) · No conforme (0) · N/A (no aplica).'),
      rows: [
        g('H1', 'Port des équipements de protection individuelle (EPI)', 'Use of personal protective equipment (PPE)', 'Uso de equipos de protección individual (EPI)'),
        g('H2', 'Disponibilité des installations sanitaires', 'Availability of sanitary facilities', 'Disponibilidad de instalaciones sanitarias'),
        g('H3', 'Propreté et hygiène des zones de travail', 'Cleanliness and hygiene of work areas', 'Limpieza e higiene de las zonas de trabajo'),
        g('H4', 'Disponibilité de l\'eau potable', 'Availability of drinking water', 'Disponibilidad de agua potable'),
        g('H5', 'Conditions de travail et ergonomie', 'Working conditions and ergonomics', 'Condiciones de trabajo y ergonomía'),
        g('H6', 'Manutention manuelle des charges', 'Manual handling of loads', 'Manipulación manual de cargas'),
        g('H7', 'Exposition au bruit, aux poussières et aux produits chimiques', 'Exposure to noise, dust and chemicals', 'Exposición a ruido, polvo y productos químicos'),
        g('H8', 'Gestion des situations de fatigue et de stress', 'Management of fatigue and stress situations', 'Gestión de situaciones de fatiga y estrés'),
        g('H9', 'Présence des fiches de données de sécurité (FDS)', 'Safety data sheets (SDS) available', 'Presencia de las fichas de datos de seguridad (FDS)'),
        g('H10', 'Respect des règles d\'hygiène spécifiques à l\'activité', 'Compliance with activity-specific hygiene rules', 'Cumplimiento de las normas de higiene específicas de la actividad')
      ],
      obs: { id: 'obs_sante', req: false, t: L('Observation – santé et hygiène', 'Observation – health and hygiene', 'Observación – salud e higiene') }
    },
    {
      id: 'secu', grid: 'conf', photoKey: 'secu',
      title: L('Rubrique 3 – Sécurité au travail', 'Section 3 – Occupational safety', 'Sección 3 – Seguridad en el trabajo'),
      help: L('Rubrique centrale de la visite. Conforme (2) · Partiellement conforme (1) · Non conforme (0) · N/A.',
        'Core section of the visit. Compliant (2) · Partially compliant (1) · Non-compliant (0) · N/A.',
        'Sección central de la visita. Conforme (2) · Parcialmente conforme (1) · No conforme (0) · N/A.'),
      rows: [
        g('S1', 'EPI : port et conformité des équipements', 'PPE: use and compliance of equipment', 'EPI: uso y conformidad de los equipos'),
        g('S2', 'Travail en hauteur : harnais, garde-corps, échafaudages', 'Work at height: harnesses, guardrails, scaffolding', 'Trabajo en altura: arneses, barandillas, andamios'),
        g('S3', 'Électricité : coffrets, câbles, mise à la terre', 'Electricity: panels, cables, earthing', 'Electricidad: cuadros, cables, puesta a tierra'),
        g('S4', 'Levage : élingues, accessoires, plan de levage', 'Lifting: slings, accessories, lifting plan', 'Izado: eslingas, accesorios, plan de izado'),
        g('S5', 'Circulation : séparation piétons / engins', 'Traffic: pedestrian / machinery segregation', 'Circulación: separación peatones / maquinaria'),
        g('S6', 'Engins : état, contrôles et autorisations', 'Machinery: condition, inspections and authorisations', 'Maquinaria: estado, controles y autorizaciones'),
        g('S7', 'Permis de travail : disponibilité et conformité', 'Work permits: availability and compliance', 'Permisos de trabajo: disponibilidad y conformidad'),
        g('S8', 'Travaux à chaud : permis, extincteurs, surveillance', 'Hot work: permit, extinguishers, fire watch', 'Trabajos en caliente: permiso, extintores, vigilancia'),
        g('S9', 'Espaces confinés : autorisation, contrôle atmosphérique, secours', 'Confined spaces: authorisation, atmosphere testing, rescue', 'Espacios confinados: autorización, control atmosférico, rescate'),
        g('S10', 'Incendie : extincteurs, accès et moyens d\'intervention', 'Fire: extinguishers, access and response means', 'Incendio: extintores, accesos y medios de intervención'),
        g('S11', 'Balisage : signalisation et délimitation des zones', 'Barriers: signage and zone demarcation', 'Balizamiento: señalización y delimitación de zonas'),
        g('S12', 'Ordre et rangement : propreté et dégagement des accès', 'Housekeeping: tidiness and clear access routes', 'Orden y limpieza: pulcritud y accesos despejados')
      ],
      obs: { id: 'obs_secu', req: false, t: L('Observation – sécurité', 'Observation – safety', 'Observación – seguridad') }
    },
    {
      id: 'env', grid: 'conf', photoKey: 'env',
      title: L('Rubrique 4 – Environnement', 'Section 4 – Environment', 'Sección 4 – Medio ambiente'),
      help: L('Conforme (2) · Partiellement conforme (1) · Non conforme (0) · N/A.',
        'Compliant (2) · Partially compliant (1) · Non-compliant (0) · N/A.',
        'Conforme (2) · Parcialmente conforme (1) · No conforme (0) · N/A.'),
      rows: [
        g('E1', 'Tri et séparation des déchets', 'Waste sorting and segregation', 'Clasificación y separación de residuos'),
        g('E2', 'Stockage et évacuation des déchets', 'Waste storage and removal', 'Almacenamiento y retirada de residuos'),
        g('E3', 'Gestion des huiles et produits chimiques', 'Management of oils and chemicals', 'Gestión de aceites y productos químicos'),
        g('E4', 'Prévention des déversements accidentels', 'Prevention of accidental spills', 'Prevención de derrames accidentales'),
        g('E5', 'Protection des sols et des réseaux d\'eau', 'Protection of soil and water networks', 'Protección del suelo y de las redes de agua'),
        g('E6', 'Maîtrise des poussières', 'Dust control', 'Control del polvo'),
        g('E7', 'Maîtrise du bruit', 'Noise control', 'Control del ruido'),
        g('E8', 'Gestion des eaux usées', 'Wastewater management', 'Gestión de aguas residuales'),
        g('E9', 'Prévention des pollutions accidentelles', 'Prevention of accidental pollution', 'Prevención de contaminaciones accidentales'),
        g('E10', 'Respect des zones environnementales sensibles', 'Respect of sensitive environmental areas', 'Respeto de las zonas ambientales sensibles'),
        g('E11', 'Disponibilité des kits antipollution', 'Availability of spill kits', 'Disponibilidad de kits antiderrames')
      ],
      obs: { id: 'obs_env', req: false, t: L('Observation – environnement', 'Observation – environment', 'Observación – medio ambiente') }
    },
    {
      id: 'lead', grid: 'lead', photoKey: 'lead',
      title: L('Rubrique 5 – Comportement et leadership HSE', 'Section 5 – HSE behaviour and leadership', 'Sección 5 – Comportamiento y liderazgo HSE'),
      help: L('Cette rubrique mesure l\'engagement du management et la culture HSE des équipes. Oui (2) · Partiellement (1) · Non (0) · N/A.',
        'This section measures management commitment and the HSE culture of the teams. Yes (2) · Partially (1) · No (0) · N/A.',
        'Esta sección mide el compromiso de la dirección y la cultura HSE de los equipos. Sí (2) · Parcialmente (1) · No (0) · N/A.'),
      rows: [
        g('L1', 'Les équipes connaissent-elles les risques de leurs activités ?', 'Do the teams know the risks of their activities?', '¿Conocen los equipos los riesgos de sus actividades?'),
        g('L2', 'Les consignes HSE sont-elles comprises ?', 'Are the HSE instructions understood?', '¿Se entienden las instrucciones HSE?'),
        g('L3', 'Les collaborateurs portent-ils correctement leurs EPI ?', 'Do employees wear their PPE correctly?', '¿Llevan correctamente los EPI los colaboradores?'),
        g('L4', 'Les travailleurs osent-ils signaler les situations dangereuses ?', 'Do workers dare to report dangerous situations?', '¿Se atreven los trabajadores a señalar situaciones peligrosas?'),
        g('L5', 'Les responsables de proximité interviennent-ils face aux écarts ?', 'Do line supervisors intervene when deviations occur?', '¿Intervienen los responsables de proximidad ante las desviaciones?'),
        g('L6', 'Les équipes participent-elles aux causeries HSE ?', 'Do the teams take part in HSE toolbox talks?', '¿Participan los equipos en las charlas HSE?'),
        g('L7', 'Les bonnes pratiques sont-elles partagées ?', 'Are good practices shared?', '¿Se comparten las buenas prácticas?'),
        g('L8', 'Les collaborateurs sont-ils impliqués dans l\'amélioration des conditions de travail ?', 'Are employees involved in improving working conditions?', '¿Participan los colaboradores en la mejora de las condiciones de trabajo?')
      ],
      obs: { id: 'obs_lead', req: true, t: L('Observation – échanges avec les équipes (sujets, difficultés, propositions)', 'Observation – discussions with the teams (topics, difficulties, proposals)', 'Observación – intercambios con los equipos (temas, dificultades, propuestas)') }
    },
    {
      id: 'bp', photoKey: 'bp',
      title: L('Rubrique 6 – Valorisation des bonnes pratiques', 'Section 6 – Recognising good practices', 'Sección 6 – Valoración de las buenas prácticas'),
      help: L('Reconnaître ce qui fonctionne. Exemple : un chef d\'équipe arrête spontanément une opération de levage après avoir constaté une anomalie sur une élingue. Cette situation est valorisée comme bonne pratique, même sans accident.',
        'Recognise what works. Example: a team leader spontaneously stops a lifting operation after noticing a defect on a sling. This is recognised as a good practice, even without an accident.',
        'Reconocer lo que funciona. Ejemplo: un jefe de equipo detiene espontáneamente una operación de izado tras detectar una anomalía en una eslinga. Se valora como buena práctica, aunque no haya habido accidente.'),
      fields: [
        { id: 'bp', type: 'radio', req: true, list: 'ouinon', t: L('Une bonne pratique a-t-elle été observée ?', 'Was a good practice observed?', '¿Se observó alguna buena práctica?') },
        { id: 'bpType', type: 'checkbox', req: true, list: 'bpType', showIf: ['bp', 'oui'], t: L('Type de bonne pratique', 'Type of good practice', 'Tipo de buena práctica') },
        { id: 'bpQui', type: 'text', req: true, max: 300, showIf: ['bp', 'oui'], t: L('Collaborateur(s) ou équipe concerné(s)', 'Employee(s) or team concerned', 'Colaborador(es) o equipo afectado(s)') },
        { id: 'bpReco', type: 'checkbox', req: true, list: 'bpReco', showIf: ['bp', 'oui'], t: L('Reconnaissance proposée', 'Recognition proposed', 'Reconocimiento propuesto') },
        { id: 'bpDesc', type: 'textarea', req: true, max: 3000, showIf: ['bp', 'oui'], t: L('Observation – description de la bonne pratique', 'Observation – description of the good practice', 'Observación – descripción de la buena práctica'), help: OBS_HELP }
      ]
    },
    {
      id: 'ecarts', special: 'ecarts',
      title: L('Rubrique 7 – Écarts et situations dangereuses', 'Section 7 – Deviations and dangerous situations', 'Sección 7 – Desviaciones y situaciones peligrosas'),
      help: L('⚠ Un risque critique exige une intervention immédiate sur place. Elle ne doit jamais attendre la soumission du formulaire ni le traitement du tableau de bord.',
        '⚠ A critical risk requires immediate action on site. It must never wait for the form to be submitted.',
        '⚠ Un riesgo crítico exige una intervención inmediata en el lugar. Nunca debe esperar al envío del formulario.'),
      fields: [
        { id: 'ecart', type: 'radio', req: true, list: 'ouinon', t: L('Un écart ou une situation dangereuse a-t-il été constaté ?', 'Was a deviation or dangerous situation observed?', '¿Se constató alguna desviación o situación peligrosa?') }
      ],
      ecartFields: [
        { id: 'nature', type: 'radio', req: true, list: 'nature', t: L('Nature de l\'écart', 'Nature of the deviation', 'Naturaleza de la desviación') },
        { id: 'niveau', type: 'radio', req: true, list: 'niveau', t: L('Niveau de risque', 'Risk level', 'Nivel de riesgo') },
        { id: 'desc', type: 'textarea', req: true, max: 3000, t: L('Observation : description précise', 'Observation: precise description', 'Observación: descripción precisa'), help: OBS_HELP },
        { id: 'mesure', type: 'textarea', req: true, max: 2000, t: L('Mesure immédiate prise sur le terrain', 'Immediate action taken on site', 'Medida inmediata adoptada en el terreno') },
        { id: 'resp', type: 'text', req: true, max: 120, t: L('Responsable de l\'action', 'Person responsible for the action', 'Responsable de la acción') },
        { id: 'delai', type: 'date', req: true, t: L('Délai de traitement', 'Deadline', 'Plazo de tratamiento'), help: L('Critique : 24 h · Élevé : 7 jours · Moyen : 15 jours · Faible : 30 jours', 'Critical: 24 h · High: 7 days · Medium: 15 days · Low: 30 days', 'Crítico: 24 h · Alto: 7 días · Medio: 15 días · Bajo: 30 días') }
      ]
    },
    {
      id: 'final', photoKey: 'final',
      title: L('Rubrique 8 – Engagement du responsable hiérarchique', 'Section 8 – Commitment of the line manager', 'Sección 8 – Compromiso del responsable jerárquico'),
      help: L('La visite se termine par un engagement concret.', 'The visit ends with a concrete commitment.', 'La visita termina con un compromiso concreto.'),
      fields: [
        { id: 'positif', type: 'text', req: true, max: 500, t: L('Principal point positif constaté', 'Main positive point observed', 'Principal punto positivo observado') },
        { id: 'risque', type: 'text', req: true, max: 500, t: L('Principal risque identifié', 'Main risk identified', 'Principal riesgo identificado') },
        { id: 'amelio', type: 'text', req: true, max: 500, t: L('Amélioration prioritaire à engager', 'Priority improvement to undertake', 'Mejora prioritaria a emprender') },
        { id: 'message', type: 'text', req: true, max: 500, t: L('Message HSE partagé avec les équipes', 'HSE message shared with the teams', 'Mensaje HSE compartido con los equipos') },
        { id: 'engagement', type: 'textarea', req: true, max: 2000, t: L('Engagement du responsable hiérarchique', 'Commitment of the line manager', 'Compromiso del responsable jerárquico') },
        { id: 'suivi', type: 'radio', req: true, list: 'ouinon', t: L('Une visite de suivi est-elle nécessaire ?', 'Is a follow-up visit necessary?', '¿Es necesaria una visita de seguimiento?') },
        { id: 'suiviDate', type: 'date', req: false, showIf: ['suivi', 'oui'], t: L('Date prévue de la visite de suivi', 'Planned date of the follow-up visit', 'Fecha prevista de la visita de seguimiento') },
        { id: 'obsFinale', type: 'textarea', req: true, max: 3000, t: L('Observation – synthèse finale du responsable', 'Observation – final summary of the manager', 'Observación – síntesis final del responsable'), help: OBS_HELP }
      ]
    }
  ];

  // Sections qui acceptent des photos (clé = section de la photo dans la fiche)
  const PHOTO_SECTIONS = ['info', 'sante', 'secu', 'env', 'lead', 'bp', 'ecart1', 'ecart2', 'ecart3', 'final'];
  const PHOTO_LABELS = {
    info: L('Informations générales', 'General information', 'Información general'),
    sante: L('Santé et hygiène', 'Health and hygiene', 'Salud e higiene'),
    secu: L('Sécurité', 'Safety', 'Seguridad'),
    env: L('Environnement', 'Environment', 'Medio ambiente'),
    lead: L('Leadership et échanges', 'Leadership and discussions', 'Liderazgo e intercambios'),
    bp: L('Bonne pratique', 'Good practice', 'Buena práctica'),
    ecart1: L('Écart 1', 'Deviation 1', 'Desviación 1'),
    ecart2: L('Écart 2', 'Deviation 2', 'Desviación 2'),
    ecart3: L('Écart 3', 'Deviation 3', 'Desviación 3'),
    final: L('Compléments', 'Additional', 'Complementos')
  };
  const LIMITS = { photosParSection: 5, photosTotal: 20, octetsPhoto: 600 * 1024, octetsFiche: 12 * 1024 * 1024, ecartsMax: 3 };

  // ---------- Textes de l'interface du formulaire mobile ----------
  const UI = {
    appTitle: L('VLR HSE – Visite de Leadership et de Responsabilité', 'HSE VLR – Leadership and Responsibility Visit', 'VLR HSE – Visita de Liderazgo y Responsabilidad'),
    intro: L('La VLR HSE n\'est pas un simple contrôle : c\'est un outil de leadership, de reconnaissance et de culture HSE. Valorisez les bonnes pratiques, échangez avec les équipes, identifiez les situations dangereuses et engagez les actions.',
      'The HSE VLR is not just an inspection: it is a tool for leadership, recognition and HSE culture. Recognise good practices, talk with the teams, identify dangerous situations and commit to actions.',
      'La VLR HSE no es un simple control: es una herramienta de liderazgo, reconocimiento y cultura HSE. Valore las buenas prácticas, dialogue con los equipos, identifique situaciones peligrosas y asuma acciones.'),
    critique: L('⚠ Un risque critique exige une intervention immédiate sur place : n\'attendez pas l\'envoi du formulaire.',
      '⚠ A critical risk requires immediate action on site: do not wait for the form to be sent.',
      '⚠ Un riesgo crítico exige una intervención inmediata en el lugar: no espere al envío del formulario.'),
    project: L('Projet', 'Project', 'Proyecto'),
    step: L('Étape', 'Step', 'Paso'),
    of: L('sur', 'of', 'de'),
    prev: L('Précédent', 'Previous', 'Anterior'),
    next: L('Suivant', 'Next', 'Siguiente'),
    send: L('Envoyer la VLR', 'Send the VLR', 'Enviar la VLR'),
    choose: L('— Choisir —', '— Select —', '— Elegir —'),
    required: L('Champ obligatoire', 'Required field', 'Campo obligatorio'),
    fixErrors: L('Merci de compléter les champs obligatoires signalés en rouge.', 'Please complete the required fields marked in red.', 'Complete los campos obligatorios marcados en rojo.'),
    addPhotos: L('Ajouter des photos', 'Add photos', 'Añadir fotos'),
    photosHelp: L('Jusqu\'à 5 photos. Prenez la photo directement avec votre téléphone.', 'Up to 5 photos. Take the picture directly with your phone.', 'Hasta 5 fotos. Haga la foto directamente con su teléfono.'),
    photosMax: L('Maximum de photos atteint.', 'Maximum number of photos reached.', 'Número máximo de fotos alcanzado.'),
    remove: L('Retirer', 'Remove', 'Quitar'),
    photosTitle: L('Photos', 'Photos', 'Fotos'),
    score: L('Score', 'Score', 'Puntuación'),
    addEcart: L('+ Signaler un autre écart', '+ Report another deviation', '+ Señalar otra desviación'),
    ecartN: L('Écart n°', 'Deviation no.', 'Desviación n.º'),
    removeEcart: L('Supprimer cet écart', 'Delete this deviation', 'Eliminar esta desviación'),
    critiqueNow: L('Risque CRITIQUE : intervenez immédiatement sur place.', 'CRITICAL risk: act immediately on site.', 'Riesgo CRÍTICO: intervenga de inmediato en el lugar.'),
    sentTitle: L('Merci, votre VLR est enregistrée', 'Thank you, your VLR has been saved', 'Gracias, su VLR ha sido registrada'),
    sentOk: L('Elle a été transmise au Service QHSE.', 'It has been sent to the QHSE Department.', 'Se ha enviado al Servicio QHSE.'),
    sentLater: L('Elle est enregistrée sur votre téléphone et sera envoyée automatiquement dès que le réseau sera disponible. Gardez cette page installée ou ouverte.',
      'It is saved on your phone and will be sent automatically as soon as a network is available.',
      'Está guardada en su teléfono y se enviará automáticamente en cuanto haya red.'),
    newVlr: L('Nouvelle VLR', 'New VLR', 'Nueva VLR'),
    pending: L('en attente d\'envoi', 'waiting to be sent', 'pendiente(s) de envío'),
    sendNow: L('Envoyer maintenant', 'Send now', 'Enviar ahora'),
    sending: L('Envoi en cours…', 'Sending…', 'Enviando…'),
    offline: L('Hors ligne – vos données restent sur votre téléphone.', 'Offline – your data stays on your phone.', 'Sin conexión – sus datos permanecen en su teléfono.'),
    badQr: L('Ce QR code n\'est plus valide. Demandez au Service QHSE la nouvelle affiche du projet.', 'This QR code is no longer valid. Ask the QHSE Department for the new project poster.', 'Este código QR ya no es válido. Solicite al Servicio QHSE el nuevo cartel del proyecto.'),
    rejected: L('La VLR n\'a pas pu être envoyée : QR code invalide ou désactivé.', 'The VLR could not be sent: invalid or disabled QR code.', 'No se pudo enviar la VLR: código QR no válido o desactivado.'),
    noProject: L('Lien incomplet. Scannez de nouveau le QR code affiché sur le chantier.', 'Incomplete link. Please scan the QR code displayed on site again.', 'Enlace incompleto. Vuelva a escanear el código QR del proyecto.'),
    chooseProject: L('Choisissez le projet', 'Choose the project', 'Elija el proyecto'),
    draftRestored: L('Brouillon restauré.', 'Draft restored.', 'Borrador restaurado.'),
    clearDraft: L('Effacer le brouillon', 'Clear draft', 'Borrar borrador'),
    needAll: L('Répondez à chaque ligne.', 'Answer every line.', 'Responda a cada línea.'),
    tooBig: L('La fiche est trop volumineuse : retirez quelques photos.', 'The form is too large: remove a few photos.', 'La ficha es demasiado voluminosa: quite algunas fotos.'),
    install: L('Astuce : ajoutez cette page à l\'écran d\'accueil pour y accéder rapidement.', 'Tip: add this page to your home screen for quick access.', 'Consejo: añada esta página a la pantalla de inicio.'),
    visitorNote: L('Aucun compte n\'est nécessaire : indiquez simplement votre nom.', 'No account is needed: just enter your name.', 'No se necesita cuenta: indique solo su nombre.')
  };

  // ---------- Utilitaires ----------
  const tr = (obj, lang) => (obj && (obj[lang] || obj.fr)) || '';
  const listLabel = (list, code, lang) => { const f = (LISTS[list] || []).find(x => x[0] === code); return f ? tr(f[1], lang || 'fr') : (code || ''); };
  const gridOptLabel = (kind, v, lang) => { const f = GRIDS_OPTS[kind].find(x => x.v === v); return f ? tr(f.t, lang || 'fr') : (v || ''); };
  const section = id => SECTIONS.find(s => s.id === id);
  const GRID_SECTIONS = SECTIONS.filter(s => s.grid);
  const rowLabel = (secId, code, lang) => { const s = section(secId); const r = s && s.rows && s.rows.find(x => x.id === code); return r ? tr(r.t, lang || 'fr') : code; };

  // ---------- Score ----------
  function tauxGrille(sec, valeurs) {
    let pts = 0, max = 0, nc = 0;
    (sec.rows || []).forEach(r => {
      const v = valeurs && valeurs[r.id];
      const o = GRIDS_OPTS[sec.grid].find(x => x.v === v);
      if (o && o.pts !== null) { pts += o.pts; max += 2; if (o.pts === 0) nc++; }
    });
    return { pts, max, nc, taux: max ? pts / max : null };
  }
  function niveauGlobal(t) {
    if (t === null || t === undefined) return '';
    return t >= 0.9 ? 'Excellent' : t >= 0.75 ? 'Satisfaisant' : t >= 0.6 ? 'À améliorer' : 'Insuffisant';
  }
  function scores(rep) {
    const out = { sante: null, secu: null, env: null, lead: null, global: null, niveau: '', nbNC: 0, ncCodes: [] };
    let P = 0, M = 0;
    GRID_SECTIONS.forEach(sec => {
      const r = tauxGrille(sec, rep[sec.id] || {});
      out[sec.id] = r.taux; P += r.pts; M += r.max; out.nbNC += r.nc;
      (sec.rows || []).forEach(row => { if ((rep[sec.id] || {})[row.id] === 'N') out.ncCodes.push(row.id); });
    });
    out.global = M ? P / M : null;
    out.niveau = niveauGlobal(out.global);
    return out;
  }

  // ---------- Visibilité conditionnelle & validation (formulaire mobile) ----------
  const visible = (f, rep) => !f.showIf || rep[f.showIf[0]] === f.showIf[1];
  const vide = v => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

  function champsManquants(sec, rep) {
    const miss = [];
    if (sec.grid) {
      const vals = rep[sec.id] || {};
      sec.rows.forEach(r => { if (!vals[r.id]) miss.push(sec.id + '.' + r.id); });
      if (sec.obs && sec.obs.req && vide(rep[sec.obs.id])) miss.push(sec.obs.id);
      return miss;
    }
    (sec.fields || []).forEach(f => { if (f.req && visible(f, rep) && vide(rep[f.id])) miss.push(f.id); });
    if (sec.special === 'ecarts' && rep.ecart === 'oui') {
      const list = rep.ecarts || [];
      if (list.length === 0) miss.push('ecarts.0');
      list.forEach((e, i) => sec.ecartFields.forEach(f => { if (f.req && vide(e[f.id])) miss.push('ecarts.' + i + '.' + f.id); }));
    }
    return miss;
  }

  // ---------- Validation stricte d'une fiche reçue (côté PC) ----------
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
  const clean = (v, max) => String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max || 500);
  const inList = (list, v) => (LISTS[list] || []).some(x => x[0] === v);

  function assainirFiche(raw) {
    const err = [];
    if (!raw || typeof raw !== 'object') return { ok: false, errors: ['format'] };
    const id = clean(raw.id, 64);
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) err.push('id');
    const projet = clean(raw.projet, 40);
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(projet)) err.push('projet');
    const langue = LANGS.includes(raw.langue) ? raw.langue : 'fr';
    const creeLe = isNaN(Date.parse(raw.creeLe)) ? new Date().toISOString() : new Date(raw.creeLe).toISOString();
    const r = raw.reponses && typeof raw.reponses === 'object' ? raw.reponses : {};
    const rep = {};

    SECTIONS.forEach(sec => {
      if (sec.grid) {
        rep[sec.id] = {};
        sec.rows.forEach(row => {
          const v = r[sec.id] && r[sec.id][row.id];
          if (GRIDS_OPTS[sec.grid].some(o => o.v === v)) rep[sec.id][row.id] = v;
        });
        if (sec.obs) rep[sec.obs.id] = clean(r[sec.obs.id], 3000);
        return;
      }
      (sec.fields || []).forEach(f => {
        const v = r[f.id];
        if (f.type === 'date') rep[f.id] = ISO_DATE.test(v || '') ? v : '';
        else if (f.type === 'number') { const n = parseInt(v, 10); rep[f.id] = isFinite(n) && n >= 0 && n < 100000 ? n : ''; }
        else if (f.type === 'select' || f.type === 'radio') rep[f.id] = inList(f.list, v) ? v : '';
        else if (f.type === 'checkbox') rep[f.id] = Array.isArray(v) ? v.filter(x => inList(f.list, x)) : [];
        else rep[f.id] = clean(v, f.max || 500);
      });
    });
    // Écarts
    rep.ecarts = [];
    if (rep.ecart === 'oui' && Array.isArray(r.ecarts)) {
      r.ecarts.slice(0, LIMITS.ecartsMax).forEach(e => {
        if (!e || typeof e !== 'object') return;
        rep.ecarts.push({
          nature: inList('nature', e.nature) ? e.nature : '',
          niveau: inList('niveau', e.niveau) ? e.niveau : '',
          desc: clean(e.desc, 3000), mesure: clean(e.mesure, 2000), resp: clean(e.resp, 120),
          delai: ISO_DATE.test(e.delai || '') ? e.delai : ''
        });
      });
    }
    if (!rep.visiteur) err.push('visiteur');
    if (!rep.date) rep.date = creeLe.slice(0, 10);

    // Photos : type MIME + taille + signature binaire vérifiés
    const photos = [];
    let total = 0;
    (Array.isArray(raw.photos) ? raw.photos : []).slice(0, LIMITS.photosTotal).forEach((p, i) => {
      if (!p || typeof p.data !== 'string' || !PHOTO_SECTIONS.includes(p.sec)) return;
      const m = PHOTO_RE.exec(p.data);
      if (!m) return;
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length === 0 || buf.length > LIMITS.octetsPhoto * 2) return;
      const okSig = (m[1] === 'jpeg' && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) ||
        (m[1] === 'png' && buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a') ||
        (m[1] === 'webp' && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP');
      if (!okSig) return;
      total += buf.length;
      photos.push({ sec: p.sec, ext: m[1] === 'jpeg' ? 'jpg' : m[1], buf, nom: clean(p.nom, 80) || ('photo' + (i + 1)) });
    });
    return { ok: err.length === 0, errors: err, fiche: { id, projet, langue, creeLe, reponses: rep, photos, nbPhotos: photos.length, octetsPhotos: total } };
  }

  return { OBS_HELP, LANGS, LISTS, GRIDS_OPTS, SECTIONS, GRID_SECTIONS, PHOTO_SECTIONS, PHOTO_LABELS, LIMITS, UI, DELAI_JOURS,
    tr, listLabel, gridOptLabel, rowLabel, section, tauxGrille, niveauGlobal, scores, visible, vide, champsManquants, assainirFiche };
});
