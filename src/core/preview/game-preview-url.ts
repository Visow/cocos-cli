/**
 * Build the URL opened by the CLI browser preview.
 */
export function getExternalGamePreviewUrl(serverUrl: string, scene?: string): string {
    const url = new URL(serverUrl);
    if (scene) {
        url.searchParams.set('scene', scene);
    }
    return url.toString();
}
