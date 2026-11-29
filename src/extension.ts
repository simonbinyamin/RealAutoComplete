import * as vscode from 'vscode';
import { SmokeTestViewProvider } from './SmokeTestViewProvider';

export function activate(context: vscode.ExtensionContext): void {
	const provider = new SmokeTestViewProvider(context);
	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider('realapitester.smokeTests', provider),
		vscode.commands.registerCommand('realapitester.real-csharp-autocomplete', () => {
			void vscode.commands.executeCommand('workbench.view.extension.realapitester');
		})
	);
}

export function deactivate(): void {}
