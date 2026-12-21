import { http, HttpResponse } from 'msw'
import { mockProfiles } from './profiles'

export const handlers = [
  http.get('/api/profiles', () => HttpResponse.json({ profiles: mockProfiles })),
  http.get('/api/cities', () => HttpResponse.json({ cities: ['São Paulo', 'Rio de Janeiro', 'Belo Horizonte', 'Curitiba', 'Florianópolis', 'Brasília', 'Salvador', 'Porto Alegre'] })),
]

