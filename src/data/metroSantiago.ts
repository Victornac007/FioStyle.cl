export interface MetroLineGroup {
  line: string;
  stations: string[];
}

export const SANTIAGO_METRO_LINES: MetroLineGroup[] = [
  {
    line: 'Línea 1 (Roja)',
    stations: [
      'L1 · Los Dominicos',
      'L1 · Manquehue',
      'L1 · Escuela Militar',
      'L1 · Tobalaba',
      'L1 · Los Leones',
      'L1 · Pedro de Valdivia',
      'L1 · Manuel Montt',
      'L1 · Salvador',
      'L1 · Baquedano',
      'L1 · Universidad Católica',
      'L1 · Santa Lucía',
      'L1 · Universidad de Chile',
      'L1 · La Moneda',
      'L1 · Los Héroes',
      'L1 · Estación Central',
      'L1 · Pajaritos',
    ],
  },
  {
    line: 'Línea 2 (Amarilla)',
    stations: [
      'L2 · Vespucio Norte',
      'L2 · Cal y Canto',
      'L2 · Santa Ana',
      'L2 · Parque O’Higgins',
      'L2 · Franklin',
      'L2 · Lo Ovalle',
      'L2 · La Cisterna',
    ],
  },
  {
    line: 'Línea 3 (Café)',
    stations: [
      'L3 · Plaza Quilicura',
      'L3 · Plaza de Armas',
      'L3 · Parque Almagro',
      'L3 · Matta',
      'L3 · Irarrázaval',
      'L3 · Ñuñoa',
      'L3 · Chile España',
      'L3 · Plaza Egaña',
      'L3 · Fernando Castillo Velasco',
    ],
  },
  {
    line: 'Línea 4 (Azul)',
    stations: [
      'L4 · Cristóbal Colón',
      'L4 · Francisco Bilbao',
      'L4 · Príncipe de Gales',
      'L4 · Simón Bolívar',
      'L4 · Grecia',
      'L4 · Macul',
      'L4 · Vicuña Mackenna',
      'L4 · Vicente Valdés',
      'L4 · Plaza de Puente Alto',
    ],
  },
  {
    line: 'Línea 5 (Verde)',
    stations: [
      'L5 · Plaza de Maipú',
      'L5 · Quinta Normal',
      'L5 · Bellas Artes',
      'L5 · Parque Bustamante',
      'L5 · Santa Isabel',
      'L5 · Ñuble',
      'L5 · Pedrero',
      'L5 · Bellavista de La Florida',
    ],
  },
  {
    line: 'Línea 6 (Morada)',
    stations: [
      'L6 · Cerrillos',
      'L6 · Estadio Nacional',
      'L6 · Inés de Suárez',
      'L6 · Bío Bío',
    ],
  },
];

export const DELIVERY_TIME_SLOTS: string[] = [
  '10:00 - 11:00',
  '11:00 - 12:00',
  '12:30 - 13:30',
  '14:00 - 15:00',
  '15:30 - 16:30',
  '17:00 - 18:00',
  '18:30 - 19:30',
  '19:30 - 20:30',
];
