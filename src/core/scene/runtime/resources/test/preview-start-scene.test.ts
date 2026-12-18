import { pickPreviewStartScene } from '../settings';

describe('preview default start scene', () => {
    it('skips engine template scenes and uses the first project scene', () => {
        expect(pickPreviewStartScene([
            { url: 'db://internal/default_file_content/scene/2d.scene', uuid: '0359b2f1-3a37-43fa-9c1c-bbe2b353ea1f' },
            { url: 'db://internal/default_file_content/scene/3d.scene', uuid: '3b7550e2-beea-4079-ad8d-dfef104086bd' },
            { url: 'db://assets/cases/2D/2d-rendering-in-3d.scene', uuid: 'd3fc11bc-05dc-4e60-bc4f-f682fa74e8b6' },
        ])).toBe('d3fc11bc-05dc-4e60-bc4f-f682fa74e8b6');
    });

    it('falls back to an engine template only when the project has no scene', () => {
        expect(pickPreviewStartScene([
            { url: 'db://internal/default_file_content/scene/2d.scene', uuid: '0359b2f1-3a37-43fa-9c1c-bbe2b353ea1f' },
        ])).toBe('0359b2f1-3a37-43fa-9c1c-bbe2b353ea1f');
    });
});
