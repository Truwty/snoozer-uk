import type { AccountLocale } from "@/lib/account-locale";

export type HomepageFeatureKey = "design" | "connections" | "widgets" | "insights";

export type HomepageFeatureGroup = {
  key: HomepageFeatureKey;
  label: string;
  title: string;
  description: string;
  items: string[];
};

export type HomepageRedesignCopy = {
  heroEyebrow: string;
  heroFirstLine: string;
  heroSecondLine: string;
  heroNote: string;
  showcaseEyebrow: string;
  showcaseTitle: string;
  showcaseDescription: string;
  profilePreviewLabel: string;
  profileTab: string;
  studioTab: string;
  analyticsTab: string;
  studioPreviewLabel: string;
  analyticsPreviewLabel: string;
  featureEyebrow: string;
  featureTitle: string;
  featureDescription: string;
  featureLink: string;
  featureGroups: HomepageFeatureGroup[];
  communityEyebrow: string;
  communityTitle: string;
  communityDescription: string;
  communityButton: string;
  communityEmpty: string;
  finalTitle: string;
  finalDescription: string;
  createPageButton: string;
  openStudioButton: string;
  pricingButton: string;
  demoDataLabel: string;
};

const copy: Record<AccountLocale, HomepageRedesignCopy> = {
  "en-US": {
    heroEyebrow: "A HOME FOR EVERYTHING YOU SHARE",
    heroFirstLine: "Your whole world.",
    heroSecondLine: "One link.",
    heroNote: "Free to start. Yours to shape.",
    showcaseEyebrow: "ONE PROFILE. YOUR ENTIRE PRESENCE.",
    showcaseTitle: "See what your page can become.",
    showcaseDescription: "Explore a public profile, the tools behind it and the insights that help you understand it.",
    profilePreviewLabel: "Example public profile",
    profileTab: "Profile",
    studioTab: "Studio",
    analyticsTab: "Analytics",
    studioPreviewLabel: "Studio preview",
    analyticsPreviewLabel: "Illustrative analytics",
    featureEyebrow: "EXPLORE SNOOZER",
    featureLink: "Explore the Help Centre",
    featureTitle: "More than a link in your bio.",
    featureDescription: "Start with a page. Add the tools and details that make it yours.",
    featureGroups: [
      { key: "design", label: "Design", title: "Make it unmistakably yours.", description: "Shape the look and feel of your profile, from the first colour to the smallest detail.", items: ["Themes, templates and layouts", "Custom backgrounds, frames and effects", "Typography, link styles and motion"] },
      { key: "connections", label: "Connections", title: "Bring your online world together.", description: "Give people one clear place to find your work, communities and activity.", items: ["Social links with recognisable brand icons", "Discord presence and activity", "Music, media and project links"] },
      { key: "widgets", label: "Interaction", title: "Give visitors something to do.", description: "Turn a profile into a place people can explore and take part in.", items: ["Guestbooks and testimonials", "Polls and profile FAQs", "Galleries, projects and profile widgets"] },
      { key: "insights", label: "Insights", title: "Understand what reaches people.", description: "See how your profile performs and choose where you want to be discovered.", items: ["Profile views and link analytics", "Opt-in creator discovery", "Community leaderboards and account tools"] },
    ],
    communityEyebrow: "SNOOZER DISCOVER",
    communityTitle: "Find people building interesting things.",
    communityDescription: "Explore creators who have chosen to appear in Snoozer Discover.",
    communityButton: "Explore Discover",
    communityEmpty: "Creator collections will appear here as they are curated. You can browse public profiles in Discover.",
    finalTitle: "Ready to make it yours?",
    finalDescription: "Create your free page and bring the things you want to share into one place.",
    createPageButton: "Create your free page",
    openStudioButton: "Open your Studio",
    pricingButton: "Explore pricing",
    demoDataLabel: "DEMO DATA",
  },
  "es-ES": {
    heroEyebrow: "UN LUGAR PARA TODO LO QUE COMPARTES",
    heroFirstLine: "Todo tu mundo.",
    heroSecondLine: "Un solo enlace.",
    heroNote: "Empieza gratis. Dale tu estilo.",
    showcaseEyebrow: "UN PERFIL. TODA TU PRESENCIA.",
    showcaseTitle: "Descubre en qué puede convertirse tu página.",
    showcaseDescription: "Explora un perfil público, las herramientas que lo crean y las estadísticas para entenderlo.",
    profilePreviewLabel: "Ejemplo de perfil público",
    profileTab: "Perfil",
    studioTab: "Studio",
    analyticsTab: "Analíticas",
    studioPreviewLabel: "Vista previa de Studio",
    analyticsPreviewLabel: "Analíticas ilustrativas",
    featureEyebrow: "EXPLORA SNOOZER",
    featureLink: "Explora el Centro de ayuda",
    featureTitle: "Mucho más que un enlace en tu biografía.",
    featureDescription: "Empieza con una página. Añade las herramientas y detalles que la hacen tuya.",
    featureGroups: [
      { key: "design", label: "Diseño", title: "Haz que sea inconfundiblemente tuya.", description: "Da forma al aspecto de tu perfil, desde el primer color hasta el último detalle.", items: ["Temas, plantillas y diseños", "Fondos, marcos y efectos personalizados", "Tipografía, estilos de enlaces y animaciones"] },
      { key: "connections", label: "Conexiones", title: "Reúne todo tu mundo online.", description: "Ofrece un único lugar para encontrar tu trabajo, comunidades y actividad.", items: ["Enlaces sociales con iconos reconocibles", "Presencia y actividad de Discord", "Música, contenido multimedia y proyectos"] },
      { key: "widgets", label: "Interacción", title: "Ofrece algo que hacer a tus visitantes.", description: "Convierte tu perfil en un espacio que se puede explorar y en el que participar.", items: ["Libros de visitas y testimonios", "Encuestas y preguntas frecuentes", "Galerías, proyectos y widgets de perfil"] },
      { key: "insights", label: "Estadísticas", title: "Entiende cómo llegas a la gente.", description: "Consulta el rendimiento de tu perfil y decide dónde quieres aparecer.", items: ["Visitas al perfil y analíticas de enlaces", "Descubrimiento de creadores opcional", "Clasificaciones y herramientas de cuenta"] },
    ],
    communityEyebrow: "SNOOZER DISCOVER",
    communityTitle: "Encuentra personas que crean cosas interesantes.",
    communityDescription: "Explora creadores que han elegido aparecer en Snoozer Discover.",
    communityButton: "Explorar Discover",
    communityEmpty: "Las colecciones aparecerán aquí cuando estén seleccionadas. También puedes explorar perfiles públicos en Discover.",
    finalTitle: "¿Listo para hacerlo tuyo?",
    finalDescription: "Crea tu página gratis y reúne en un solo lugar todo lo que quieras compartir.",
    createPageButton: "Crea tu página gratis",
    openStudioButton: "Abrir Studio",
    pricingButton: "Ver precios",
    demoDataLabel: "DATOS DE EJEMPLO",
  },
  "pt-BR": {
    heroEyebrow: "UM LUGAR PARA TUDO O QUE VOCÊ COMPARTILHA",
    heroFirstLine: "Seu mundo inteiro.",
    heroSecondLine: "Um único link.",
    heroNote: "Comece grátis. Deixe com a sua cara.",
    showcaseEyebrow: "UM PERFIL. TODA A SUA PRESENÇA.",
    showcaseTitle: "Veja no que sua página pode se transformar.",
    showcaseDescription: "Explore um perfil público, as ferramentas para criá-lo e os dados para entendê-lo.",
    profilePreviewLabel: "Exemplo de perfil público",
    profileTab: "Perfil",
    studioTab: "Studio",
    analyticsTab: "Análises",
    studioPreviewLabel: "Prévia do Studio",
    analyticsPreviewLabel: "Análises ilustrativas",
    featureEyebrow: "EXPLORE O SNOOZER",
    featureLink: "Explorar a Central de Ajuda",
    featureTitle: "Muito mais que um link na bio.",
    featureDescription: "Comece com uma página. Adicione ferramentas e detalhes que deixam tudo com a sua cara.",
    featureGroups: [
      { key: "design", label: "Design", title: "Deixe tudo com a sua identidade.", description: "Personalize a aparência do seu perfil, da primeira cor ao menor detalhe.", items: ["Temas, modelos e layouts", "Planos de fundo, molduras e efeitos", "Tipografia, links e animações"] },
      { key: "connections", label: "Conexões", title: "Reúna seu mundo online.", description: "Ofereça um lugar simples para encontrar seu trabalho, comunidades e atividade.", items: ["Links sociais com ícones das marcas", "Presença e atividade no Discord", "Música, mídia e projetos"] },
      { key: "widgets", label: "Interação", title: "Dê algo para seus visitantes fazerem.", description: "Transforme seu perfil em um espaço para explorar e participar.", items: ["Livro de visitas e depoimentos", "Enquetes e perguntas frequentes", "Galerias, projetos e widgets de perfil"] },
      { key: "insights", label: "Dados", title: "Entenda o que alcança as pessoas.", description: "Veja o desempenho do perfil e escolha onde quer ser descoberto.", items: ["Visualizações e cliques nos links", "Descoberta de criadores opcional", "Rankings e ferramentas da conta"] },
    ],
    communityEyebrow: "SNOOZER DISCOVER",
    communityTitle: "Encontre pessoas criando coisas interessantes.",
    communityDescription: "Explore criadores que escolheram aparecer no Snoozer Discover.",
    communityButton: "Explorar Discover",
    communityEmpty: "As coleções aparecerão aqui quando forem selecionadas. Você também pode explorar perfis públicos no Discover.",
    finalTitle: "Pronto para deixar do seu jeito?",
    finalDescription: "Crie sua página grátis e reúna tudo o que deseja compartilhar em um só lugar.",
    createPageButton: "Criar minha página grátis",
    openStudioButton: "Abrir Studio",
    pricingButton: "Ver preços",
    demoDataLabel: "DADOS DE DEMONSTRAÇÃO",
  },
  "fr-FR": {
    heroEyebrow: "UN ESPACE POUR TOUT CE QUE VOUS PARTAGEZ",
    heroFirstLine: "Tout votre univers.",
    heroSecondLine: "Un seul lien.",
    heroNote: "Commencez gratuitement. Personnalisez à votre façon.",
    showcaseEyebrow: "UN PROFIL. TOUTE VOTRE PRÉSENCE.",
    showcaseTitle: "Découvrez ce que votre page peut devenir.",
    showcaseDescription: "Explorez un profil public, les outils qui le créent et les statistiques pour le comprendre.",
    profilePreviewLabel: "Exemple de profil public",
    profileTab: "Profil",
    studioTab: "Studio",
    analyticsTab: "Analyses",
    studioPreviewLabel: "Aperçu du Studio",
    analyticsPreviewLabel: "Statistiques illustratives",
    featureEyebrow: "DÉCOUVREZ SNOOZER",
    featureLink: "Découvrir le centre d'aide",
    featureTitle: "Bien plus qu'un lien dans votre bio.",
    featureDescription: "Commencez par une page. Ajoutez les outils et les détails qui la rendent unique.",
    featureGroups: [
      { key: "design", label: "Design", title: "Une page qui vous ressemble vraiment.", description: "Personnalisez votre profil, de la première couleur au moindre détail.", items: ["Thèmes, modèles et mises en page", "Arrière-plans, cadres et effets personnalisés", "Typographie, liens et animations"] },
      { key: "connections", label: "Connexions", title: "Réunissez votre univers en ligne.", description: "Offrez un seul endroit pour retrouver vos projets, communautés et activités.", items: ["Liens sociaux avec les logos des marques", "Présence et activité Discord", "Musique, médias et projets"] },
      { key: "widgets", label: "Interaction", title: "Donnez envie aux visiteurs de participer.", description: "Transformez votre profil en un espace à découvrir et à utiliser.", items: ["Livres d'or et témoignages", "Sondages et FAQ de profil", "Galeries, projets et widgets de profil"] },
      { key: "insights", label: "Statistiques", title: "Comprenez ce qui intéresse votre audience.", description: "Suivez les performances de votre profil et choisissez où apparaître.", items: ["Vues du profil et clics sur les liens", "Découverte des créateurs sur inscription", "Classements et outils de compte"] },
    ],
    communityEyebrow: "SNOOZER DISCOVER",
    communityTitle: "Rencontrez des créateurs qui font des choses intéressantes.",
    communityDescription: "Découvrez les créateurs qui ont choisi d'apparaître dans Snoozer Discover.",
    communityButton: "Explorer Discover",
    communityEmpty: "Les collections apparaîtront ici lorsqu'elles seront sélectionnées. Vous pouvez aussi explorer les profils publics dans Discover.",
    finalTitle: "Prêt à créer votre espace ?",
    finalDescription: "Créez votre page gratuitement et réunissez tout ce que vous souhaitez partager.",
    createPageButton: "Créer ma page gratuitement",
    openStudioButton: "Ouvrir Studio",
    pricingButton: "Voir les tarifs",
    demoDataLabel: "DONNÉES DE DÉMO",
  },
  "de-DE": {
    heroEyebrow: "EIN ZUHAUSE FÜR ALLES, WAS DU TEILST",
    heroFirstLine: "Deine ganze Welt.",
    heroSecondLine: "Ein einziger Link.",
    heroNote: "Kostenlos starten. Selbst gestalten.",
    showcaseEyebrow: "EIN PROFIL. DEIN GANZER AUFTRITT.",
    showcaseTitle: "Sieh, was aus deiner Seite werden kann.",
    showcaseDescription: "Entdecke ein öffentliches Profil, die Werkzeuge dahinter und die Einblicke dazu.",
    profilePreviewLabel: "Beispiel eines öffentlichen Profils",
    profileTab: "Profil",
    studioTab: "Studio",
    analyticsTab: "Analysen",
    studioPreviewLabel: "Studio-Vorschau",
    analyticsPreviewLabel: "Beispiel-Analysen",
    featureEyebrow: "SNOOZER ENTDECKEN",
    featureLink: "Hilfezentrum öffnen",
    featureTitle: "Mehr als nur ein Link in deiner Bio.",
    featureDescription: "Starte mit einer Seite. Ergänze die Werkzeuge und Details, die sie zu deiner machen.",
    featureGroups: [
      { key: "design", label: "Design", title: "Mach sie unverwechselbar.", description: "Gestalte das Aussehen deines Profils – von der ersten Farbe bis zum kleinsten Detail.", items: ["Themes, Vorlagen und Layouts", "Eigene Hintergründe, Rahmen und Effekte", "Typografie, Link-Stile und Animationen"] },
      { key: "connections", label: "Verbindungen", title: "Bring deine Online-Welt zusammen.", description: "Ein klarer Ort für deine Arbeit, Communities und Aktivitäten.", items: ["Social-Links mit echten Markensymbolen", "Discord-Präsenz und Aktivität", "Musik, Medien und Projekte"] },
      { key: "widgets", label: "Interaktion", title: "Gib Besuchern etwas zu entdecken.", description: "Mach dein Profil zu einem Ort, an dem Menschen mitmachen können.", items: ["Gästebücher und Empfehlungen", "Umfragen und Profil-FAQs", "Galerien, Projekte und Profil-Widgets"] },
      { key: "insights", label: "Einblicke", title: "Verstehe, was Menschen erreicht.", description: "Sieh, wie dein Profil ankommt, und entscheide, wo du gefunden werden möchtest.", items: ["Profilaufrufe und Link-Klicks", "Freiwillige Creator-Entdeckung", "Ranglisten und Kontowerkzeuge"] },
    ],
    communityEyebrow: "SNOOZER DISCOVER",
    communityTitle: "Finde Menschen, die spannende Dinge entwickeln.",
    communityDescription: "Entdecke Creator, die sich für Snoozer Discover entschieden haben.",
    communityButton: "Discover erkunden",
    communityEmpty: "Ausgewählte Sammlungen erscheinen hier, sobald sie kuratiert sind. Öffentliche Profile findest du auch unter Discover.",
    finalTitle: "Bereit, es zu deinem zu machen?",
    finalDescription: "Erstelle deine kostenlose Seite und bring alles an einem Ort zusammen.",
    createPageButton: "Kostenlose Seite erstellen",
    openStudioButton: "Studio öffnen",
    pricingButton: "Preise ansehen",
    demoDataLabel: "BEISPIELDATEN",
  },
  "tr-TR": {
    heroEyebrow: "PAYLAŞTIĞIN HER ŞEY İÇİN TEK BİR YER",
    heroFirstLine: "Tüm dünyan.",
    heroSecondLine: "Tek bağlantı.",
    heroNote: "Ücretsiz başla. Kendine göre düzenle.",
    showcaseEyebrow: "TEK PROFİL. TÜM ÇEVRİMİÇİ VARLIĞIN.",
    showcaseTitle: "Sayfanın neler sunabileceğini gör.",
    showcaseDescription: "Herkese açık bir profili, onu oluşturan araçları ve performansını anlamanı sağlayan verileri keşfet.",
    profilePreviewLabel: "Örnek herkese açık profil",
    profileTab: "Profil",
    studioTab: "Studio",
    analyticsTab: "Analizler",
    studioPreviewLabel: "Studio önizlemesi",
    analyticsPreviewLabel: "Örnek analizler",
    featureEyebrow: "SNOOZER'I KEŞFET",
    featureLink: "Yardım Merkezi'ni aç",
    featureTitle: "Biyografindeki bir bağlantıdan çok daha fazlası.",
    featureDescription: "Bir sayfayla başla. Onu sana özel yapan araçları ve ayrıntıları ekle.",
    featureGroups: [
      { key: "design", label: "Tasarım", title: "Tamamen sana ait olsun.", description: "İlk renkten en küçük ayrıntıya kadar profilinin görünümünü şekillendir.", items: ["Temalar, şablonlar ve düzenler", "Özel arka planlar, çerçeveler ve efektler", "Yazı tipleri, bağlantı stilleri ve hareket"] },
      { key: "connections", label: "Bağlantılar", title: "Çevrimiçi dünyanı bir araya getir.", description: "İnsanların çalışmalarını, topluluklarını ve etkinliklerini tek yerde bulmasını sağla.", items: ["Marka simgeleriyle sosyal bağlantılar", "Discord durumu ve etkinliği", "Müzik, medya ve projeler"] },
      { key: "widgets", label: "Etkileşim", title: "Ziyaretçilere katılabilecekleri şeyler sun.", description: "Profilini keşfedilecek ve etkileşim kurulacak bir alana dönüştür.", items: ["Ziyaretçi defteri ve referanslar", "Anketler ve profil SSS", "Galeriler, projeler ve profil araçları"] },
      { key: "insights", label: "İstatistikler", title: "İnsanlara nasıl ulaştığını anla.", description: "Profil performansını gör ve nerede keşfedilmek istediğine karar ver.", items: ["Profil görüntülemeleri ve bağlantı tıklamaları", "İsteğe bağlı içerik üretici keşfi", "Sıralamalar ve hesap araçları"] },
    ],
    communityEyebrow: "SNOOZER DISCOVER",
    communityTitle: "İlginç şeyler üreten insanları keşfet.",
    communityDescription: "Snoozer Discover'da yer almayı seçen içerik üreticilerini keşfet.",
    communityButton: "Discover'ı keşfet",
    communityEmpty: "Seçilen koleksiyonlar hazırlandıkça burada görünecek. Herkese açık profillere Discover üzerinden de göz atabilirsin.",
    finalTitle: "Kendine ait bir alan oluşturmaya hazır mısın?",
    finalDescription: "Ücretsiz sayfanı oluştur ve paylaşmak istediklerini tek yerde topla.",
    createPageButton: "Ücretsiz sayfanı oluştur",
    openStudioButton: "Studio'yu aç",
    pricingButton: "Fiyatları incele",
    demoDataLabel: "ÖRNEK VERİ",
  },
};

export function homepageRedesignCopy(locale: AccountLocale): HomepageRedesignCopy {
  return copy[locale] ?? copy["en-US"];
}
