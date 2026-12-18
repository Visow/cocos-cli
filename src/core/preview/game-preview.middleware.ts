import type { IMiddlewareContribution } from '../../server/interfaces';
import { Request, Response, NextFunction } from 'express';
import { basename, join, relative, isAbsolute } from 'path';
import { existsSync } from 'fs';
import { pathExists, stat } from 'fs-extra';
import ejs from 'ejs';
import { GlobalPaths } from '../../global';
import { sceneRuntimeResources } from '../scene/runtime/resources';
import { getCachedPreviewSettings, PreviewNotReadyError } from '../scene/runtime/resources/settings';

let libraryDirsCache: string[] | null = null;

async function getLibraryDirs(): Promise<string[]> {
    if (libraryDirsCache) {
        return libraryDirsCache;
    }
    const { assetDBManager } = await import('../assets');
    const dirs = Object.values(assetDBManager.assetDBInfo)
        .map((info) => info.library)
        .filter((v): v is string => !!v);
    libraryDirsCache = Array.from(new Set(dirs));
    return libraryDirsCache;
}

async function findInLibraryDirs(tail: string): Promise<string | undefined> {
    const dirs = await getLibraryDirs();
    for (const dir of dirs) {
        const full = join(dir, tail);
        const rel = relative(dir, full);
        if (rel.startsWith('..') || isAbsolute(rel)) {
            continue;
        }
        if (existsSync(full)) {
            return full;
        }
    }
    return undefined;
}

async function resolvePreviewStatic(relPath: string): Promise<string | undefined> {
    const roots = [
        join(GlobalPaths.workspace, 'static', 'web'),
        join(GlobalPaths.workspace, 'dist', 'scene-runtime'),
        join(GlobalPaths.workspace, 'src', 'core', 'scene', 'runtime', 'browser-assets'),
    ];
    for (const root of roots) {
        const full = join(root, relPath);
        const rel = relative(root, full);
        if (rel.startsWith('..') || isAbsolute(rel) || relPath.includes('\\')) {
            continue;
        }
        if (await pathExists(full) && (await stat(full)).isFile()) {
            return full;
        }
    }
    return undefined;
}

async function renderPreviewPage(req: Request, res: Response, next: NextFunction) {
    try {
        const { default: scripting } = await import('../scripting');
        const serverBaseUrl = `${req.protocol}://${req.get('host')}`;
        const scene = typeof req.query.scene === 'string' ? req.query.scene : '';
        const sceneQuery = scene ? `?scene=${encodeURIComponent(scene)}` : '';
        const projectName = scripting.projectPath ? basename(scripting.projectPath) : 'Preview';
        const html = await ejs.renderFile(join(GlobalPaths.workspace, 'static', 'web', 'game.ejs'), {
            title: `Cocos Preview - ${projectName}`,
            serverURL: serverBaseUrl,
            settingsJs: `/preview/settings.js${sceneQuery}`,
            sceneQuery,
        });
        res.set('Cache-Control', 'no-store');
        res.status(200).send(html);
    } catch (err) {
        next(err);
    }
}

export const gamePreviewResourceRoutes = [
    {
        url: '/preview/settings.js',
        async handler(req: Request, res: Response, next: NextFunction) {
            try {
                const startScene = typeof req.query.scene === 'string' ? req.query.scene : '';
                const { settings } = await getCachedPreviewSettings(startScene);
                if (!settings) {
                    return next(new Error('Generate preview settings failed.'));
                }
                if ((settings as any).splashScreen) {
                    (settings as any).splashScreen.totalTime = 50;
                }
                res.set('Cache-Control', 'no-store');
                res.type('application/javascript').send(`window._CCSettings = ${JSON.stringify(settings)};`);
            } catch (err) {
                if (err instanceof PreviewNotReadyError) {
                    res.set('Retry-After', '1');
                    return res.status(503).type('text/plain').send('// Preview initializing, please retry.');
                }
                console.error(`[preview-settings] settings.js generation FAILED (scene=${req.query.scene ?? ''}):`, err);
                next(err);
            }
        },
    },
    {
        url: /^\/(?:remote|assets)\/[^/]+\/(?:import|native)\/(.*)/,
        async handler(req: Request, res: Response, next: NextFunction) {
            try {
                const match = req.path.match(/^\/(?:remote|assets)\/[^/]+\/(?:import|native)\/(.*)/);
                if (!match) {
                    return next();
                }
                const tail = match[1].replace(/[^\\/@]+/g, encodeURIComponent);
                const hit = await findInLibraryDirs(tail);
                if (!hit) {
                    return next();
                }
                res.sendFile(hit, { dotfiles: 'allow' });
            } catch (err) {
                next(err);
            }
        },
    },
    {
        url: /^\/(?:remote|assets)\/([^/]+)\/(?:config|cc\.config)\.json$/,
        async handler(req: Request, res: Response, next: NextFunction) {
            try {
                const match = req.path.match(/^\/(?:remote|assets)\/([^/]+)\/(?:config|cc\.config)\.json$/);
                if (!match) {
                    return next();
                }
                const { bundleConfigs } = await getCachedPreviewSettings();
                const config = bundleConfigs.find((item) => item.name === match[1]);
                if (!config) {
                    return next();
                }
                res.set('Cache-Control', 'no-store');
                res.status(200).json(config);
            } catch (err) {
                next(err);
            }
        },
    },
    {
        url: /^\/(?:remote|assets)\/([^/]+)\/index\.js$/,
        async handler(req: Request, res: Response, next: NextFunction) {
            try {
                const match = req.path.match(/^\/(?:remote|assets)\/([^/]+)\/index\.js$/);
                if (!match) {
                    return next();
                }
                const { bundleConfigs } = await getCachedPreviewSettings();
                if (!bundleConfigs.find((item) => item.name === match[1])) {
                    return next();
                }
                res.type('application/javascript').send(
                    `System.register("virtual:///prerequisite-imports/${match[1]}", [], function () {` +
                    ` "use strict"; return { setters: [], execute: function () {} }; });`);
            } catch (err) {
                next(err);
            }
        },
    },
    {
        url: /^\/scene\/(.+)\.json$/,
        async handler(req: Request, res: Response, next: NextFunction) {
            try {
                const match = req.path.match(/^\/scene\/(.+)\.json$/);
                if (!match) {
                    return next();
                }
                let uuidOrUrl = match[1];
                try {
                    uuidOrUrl = decodeURIComponent(uuidOrUrl);
                } catch {
                    // keep the raw path segment
                }
                const { assetManager } = await import('../assets');
                const info = assetManager.queryAssetInfo(uuidOrUrl);
                const file = info?.library?.['.json'];
                if (!file || !existsSync(file)) {
                    return next();
                }
                res.set('Cache-Control', 'no-store');
                res.sendFile(file, { dotfiles: 'allow' });
            } catch (err) {
                next(err);
            }
        },
    },
    {
        url: /^\/static\/web\/(.+)$/,
        async handler(req: Request, res: Response, next: NextFunction) {
            try {
                const match = req.path.match(/^\/static\/web\/(.+)$/);
                if (!match) {
                    return next();
                }
                const file = await resolvePreviewStatic(decodeURIComponent(match[1]));
                if (!file) {
                    return next();
                }
                res.set('Cache-Control', 'no-store');
                res.sendFile(file, { dotfiles: 'allow' });
            } catch (err) {
                next(err);
            }
        },
    },
];

export default {
    get: [
        { url: '/', handler: renderPreviewPage },
        { url: '/preview', handler: renderPreviewPage },
        { url: '/preview/', handler: renderPreviewPage },
        ...gamePreviewResourceRoutes,
        ...(sceneRuntimeResources.get ?? []),
    ],
} as IMiddlewareContribution;
