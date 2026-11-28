// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import { triggerAsyncId } from 'async_hooks';
import { kMaxLength } from 'buffer';
import * as vscode from 'vscode';
import { Item } from './Models/Item';

import axios from 'axios';


// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export async function activate(context: vscode.ExtensionContext) {
	vscode.window.showInformationMessage('Hello World from realautocomplete!');

	const helloViewProvider: vscode.TreeDataProvider<vscode.TreeItem> = {
		getTreeItem: (item) => item,
		getChildren: () => [new vscode.TreeItem('Hello World from realautocomplete!')]
	};

	const viewDisposable = vscode.window.registerTreeDataProvider(
		'realautocomplete.helloView',
		helloViewProvider
	);
	const commandDisposable = vscode.commands.registerCommand('realautocomplete.real-csharp-autocomplete', () => {
		vscode.window.showInformationMessage('Hello World from realautocomplete!');
	});

	context.subscriptions.push(viewDisposable, commandDisposable);
}
            //int uint ulong long float double decimal short ushort byte sbyte char bool object
// this method is called when your extension is deactivated
export function deactivate() {}