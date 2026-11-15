// The configuration of the contract's example, as Agate copies it.
export const SAMPLE_CONFIG = `{
  "agate" : 1,
  "key" : "q8Zt3hV0mR7cXyL2aP5sWn9bK4fJ1uE6",
  "vault" : { "id" : "6F1C2A4E-90B3-4D7A-8E21-3C5F0A9B7D14", "name" : "Mes notes" },
  "made" : "2026-11-14T17:30:00+01:00",
  "look" : { "theme" : "auto", "accent" : "apricot", "boring" : false },
  "bases" : [
    {
      "path" : "Lectures", "name" : "Lectures", "icon" : "📚", "color" : "blue", "rev" : "7c41e0", "content" : true, "template" : "default",
      "fields" : [
        { "id" : "source", "name" : "Source", "type" : "url" },
        { "id" : "auteur", "name" : "Auteur", "type" : "text" },
        { "id" : "couverture", "name" : "Couverture", "type" : "image" },
        { "id" : "statut", "name" : "Statut", "type" : "select", "options" : ["À lire", "En cours", "Lu"], "colors" : { "À lire" : "blue", "En cours" : "orange", "Lu" : "green" }, "default" : "À lire" },
        { "id" : "genres", "name" : "Genres", "type" : "multiSelect", "options" : ["Essai", "Roman", "Tech"], "colors" : { "Essai" : "purple", "Tech" : "teal", "Roman" : 3 } },
        { "id" : "note", "name" : "Note", "type" : "rating", "max" : 5 },
        { "id" : "lu", "name" : "Lu", "type" : "checkbox", "default" : false },
        { "id" : "publie", "name" : "Publié", "type" : "date" },
        { "id" : "futur", "name" : "Futur", "type" : "hologram" }
      ]
    },
    { "path" : "Travail/Veille", "name" : "Veille", "icon" : null, "color" : "green", "rev" : "aa11bb", "content" : false, "fields" : [] }
  ]
}`;
