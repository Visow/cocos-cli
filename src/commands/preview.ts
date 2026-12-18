import chalk from 'chalk';
import { BaseCommand } from './base';

export class PreviewCommand extends BaseCommand {
    register(): void {
        this.program
            .command('preview')
            .description('Preview a Cocos project in the browser without a production build')
            .option('-j, --project <path>', 'Path to the Cocos project')
            .option('-p, --port <number>', 'Port number for the preview server', '9527')
            .option('-s, --scene <sceneUrlOrUuid>', 'Start scene (uuid or db:// url); defaults to project start scene')
            .option('--no-open', 'Do not open the preview URL in browser')
            .action(async (options: any) => {
                try {
                    const projectPath = options.project ?? this.readLocalConfigProject();
                    if (!projectPath) {
                        console.error(chalk.red('Error: --project is required. Provide it via CLI or config.local.json'));
                        process.exit(1);
                    }
                    const resolvedPath = this.validateProjectPath(projectPath);
                    const port = parseInt(options.port, 10);
                    if (isNaN(port) || port < 1 || port > 65535) {
                        console.error(chalk.red('Error: Invalid port number. Port must be between 1 and 65535.'));
                        process.exit(1);
                    }

                    const { default: Launcher } = await import('../core/launcher');
                    const launcher = new Launcher(resolvedPath);
                    await launcher.startGamePreview({
                        port,
                        scene: options.scene,
                        open: options.open,
                    });
                    process.stdin.resume();
                } catch (error) {
                    console.error(chalk.red('Failed to start preview'));
                    console.error(error);
                    process.exit(1);
                }
            });
    }
}
