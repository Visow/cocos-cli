import { getExternalGamePreviewUrl } from '../game-preview-url';
import previewMiddleware from '../game-preview.middleware';

describe('browser preview entry', () => {
    it('keeps the scene query on the preview URL', () => {
        expect(getExternalGamePreviewUrl('http://127.0.0.1:9527', 'db://assets/main.scene'))
            .toBe('http://127.0.0.1:9527/?scene=db%3A%2F%2Fassets%2Fmain.scene');
        expect(getExternalGamePreviewUrl('http://127.0.0.1:9527')).toBe('http://127.0.0.1:9527/');
    });

    it('registers the preview page and runtime resource routes', () => {
        const routes = previewMiddleware.get ?? [];
        const matches = (url: string) => routes.filter((route) => typeof route.url === 'string' ? route.url === url : route.url.test(url));
        for (const url of ['/', '/preview', '/preview/settings.js', '/assets/general/config.json', '/scene/demo.json', '/static/web/game-boot.js', '/scripting/web-env']) {
            expect(matches(url).length).toBeGreaterThan(0);
        }
    });
});
