/**
 * The form questions, in one place so both the participant page and the
 * admin page show the same labels and icons. Icons are Material Symbols names.
 */
window.SANTA_FIELDS = [
  { section: 'The basics', sectionIcon: 'badge' },
  { key: 'displayName', label: 'Your name', icon: 'person', required: true, short: true,
    hint: 'This is the name your Secret Santa will see. A nickname is fine!' },

  { section: 'Your favorite things', sectionIcon: 'favorite' },
  { key: 'colors', label: 'Favorite colors', icon: 'palette', required: true, short: true,
    placeholder: 'Forest green, anything sparkly…' },
  { key: 'snacks', label: 'Favorite snacks & candies', icon: 'cookie', required: true,
    placeholder: 'Salty, sweet, both?' },
  { key: 'moviesShows', label: 'Favorite movies & shows', icon: 'movie', required: true,
    placeholder: 'Comfort rewatches, current obsessions…' },
  { key: 'shopping', label: 'Favorite places to shop', icon: 'shopping_bag', required: true,
    hint: 'Online or in person.', placeholder: 'Target, Etsy, the local bookstore…' },
  { key: 'restaurants', label: 'Favorite restaurants', icon: 'restaurant', required: true,
    placeholder: 'Great for a gift card!' },

  { section: 'Bonus clues', sectionIcon: 'auto_awesome', note: 'Optional, but your Santa will thank you.' },
  { key: 'animal', label: 'Favorite animal', icon: 'pets', short: true },
  { key: 'drinks', label: 'Favorite drinks', icon: 'local_cafe',
    hint: 'Coffee order, tea, soda, wine, cocktails: anything goes.' },
  { key: 'sportsTeam', label: 'Favorite sports team(s)', icon: 'sports_football', short: true,
    hint: 'Not a sports person? Skip it.' },
  { key: 'character', label: 'Favorite character or cartoon', icon: 'face_5', short: true },
  { key: 'hobbies', label: 'Hobbies', icon: 'interests', placeholder: 'What do you love doing?' }
];
