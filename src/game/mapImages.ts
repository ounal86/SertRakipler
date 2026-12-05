import { MapId } from './types';

export const MAP_IMAGES: Record<MapId, string> = {
  arena: '/src/assets/images/map_arena_1796491121881.jpg',
  rooftop: '/src/assets/images/map_rooftop_1796491122786.jpg',
  docks: '/src/assets/images/map_docks_1796491123422.jpg',
  desert: '/src/assets/images/map_desert_1796491124807.jpg',
  snow: '/src/assets/images/map_snow_1796491125197.jpg',
  factory: '/src/assets/images/map_factory_1796491125149.jpg',
};

export const MAP_FALLBACK_GRADIENTS: Record<MapId, string> = {
  arena: 'linear-gradient(135deg, #0284c7 0%, #1e293b 100%)',
  rooftop: 'linear-gradient(135deg, #d97706 0%, #1e293b 100%)',
  docks: 'linear-gradient(135deg, #0369a1 0%, #9a3412 100%)',
  desert: 'linear-gradient(135deg, #b45309 0%, #78350f 100%)',
  snow: 'linear-gradient(135deg, #0284c7 0%, #475569 100%)',
  factory: 'linear-gradient(135deg, #ea580c 0%, #0f172a 100%)',
};
