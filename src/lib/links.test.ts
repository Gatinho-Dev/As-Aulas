import { describe, expect, it } from 'vitest';
import { destinoNotificacao, linkWeb } from './links';

describe('Destinos de avisos, eventos e materiais', () => {
  it('abre o conteúdo referenciado também em notificações antigas', () => {
    expect(destinoNotificacao({ link_path: '/avisos', announcement_id: 'av' })).toBe('/avisos?aviso=av');
    expect(destinoNotificacao({ link_path: '/calendario', event_id: 'ev' })).toBe('/calendario?evento=ev');
    expect(destinoNotificacao({ link_path: '/provas/1' })).toBe('/provas/1');
  });

  it('só navega internamente pelo sino', () => {
    for (const link_path of ['//example.org', '/\\example.org', 'https://example.org', '']) {
      expect(destinoNotificacao({ link_path })).toBe('/');
    }
  });

  it('aceita materiais web válidos', () => {
    expect(linkWeb('https://escola.test/material.pdf')).toBe(true);
    for (const link of [null, 1, { href: 'http://exemplo.com' }, 'arquivo.txt', 'http://', 'ftp://abc/']) {
      expect(linkWeb(link)).toBe(false);
    }
  });
});
