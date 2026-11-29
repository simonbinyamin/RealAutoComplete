import * as vscode from 'vscode';
import { SmokeTestViewProvider } from './SmokeTestViewProvider';

export function activate(context: vscode.ExtensionContext): void {
	const provider = new SmokeTestViewProvider(context);
	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider('realrouterunner.smokeTests', provider),
		vscode.commands.registerCommand('realrouterunner.real-csharp-autocomplete', () => {
			void vscode.commands.executeCommand('workbench.view.extension.realrouterunner');
		})
	);
}

export function deactivate(): void {}
