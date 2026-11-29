import * as vscode from 'vscode';
import { SmokeTestViewProvider } from './SmokeTestViewProvider';

export function activate(context: vscode.ExtensionContext): void {
	const provider = new SmokeTestViewProvider(context);
	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider('realautocomplete.smokeTests', provider),
		vscode.commands.registerCommand('realautocomplete.real-csharp-autocomplete', () => {
			void vscode.commands.executeCommand('workbench.view.extension.realautocomplete');
		})
	);
}

export function deactivate(): void {}
