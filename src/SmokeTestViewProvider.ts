import * as crypto from 'crypto';
import * as path from 'path';
import * as vscode from 'vscode';
import axios from 'axios';

export interface ApiEndpoint {
	id: string;
	method: HttpMethod;
	path: string;
	source: string;
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';

interface KeyValue {
	key: string;
	value: string;
	enabled: boolean;
}

interface SavedRequest {
	method: HttpMethod;
	path: string;
	headers: KeyValue[];
	params: KeyValue[];
	body: string;
}

interface ProjectSettings {
	baseUrl: string;
	requests: { [endpointId: string]: SavedRequest };
}

interface ProjectInfo {
	id: string;
	name: string;
	uri: vscode.Uri;
}

type WebviewMessage =
	| { type: 'selectProject'; projectId: string }
	| { type: 'refresh' }
	| { type: 'saveBaseUrl'; baseUrl: string }
	| { type: 'saveRequest'; endpointId: string; request: SavedRequest }
	| { type: 'runRequest'; endpointId: string; request: SavedRequest };

const httpAttribute = /\[(HttpGet|HttpPost|HttpPut|HttpDelete|HttpPatch|HttpHead|HttpOptions)(?:Attribute)?(?:\s*\(([^)]*)\))?\]/gi;
const methodSignature = /\b(?:public|protected|internal)\s+(?:(?:static|async|virtual|override|new|sealed)\s+)*[\w<>,?.\[\]\s]+\s+(\w+)\s*\(/;

export function parseControllerEndpoints(source: string, sourcePath: string): ApiEndpoint[] {
	const endpoints: ApiEndpoint[] = [];
	const controllerPattern = /\bclass\s+(\w+Controller)\b/g;
	let controllerMatch: RegExpExecArray | null;

	while ((controllerMatch = controllerPattern.exec(source)) !== null) {
		const openBrace = source.indexOf('{', controllerPattern.lastIndex);
		if (openBrace < 0) {
			continue;
		}
		const closeBrace = findMatchingBrace(source, openBrace);
		if (closeBrace < 0) {
			continue;
		}

		const previousClassEnd = findPreviousClosingBrace(source, controllerMatch.index);
		const classHeader = source.slice(previousClassEnd + 1, openBrace);
		const classBody = source.slice(openBrace + 1, closeBrace);
		const controllerName = controllerMatch[1].slice(0, -'Controller'.length);
		const classRouteMatch = /\[\s*Route(?:Attribute)?\s*\(\s*(?:"([^"]*)"|nameof\([^)]*\))\s*\)\s*\]/i.exec(classHeader);
		const classRoute = classRouteMatch && classRouteMatch[1] ? classRouteMatch[1] : '';
		const apiVersionMatch = /\[\s*ApiVersion(?:Attribute)?\s*\(\s*"([^"]+)"/i.exec(classHeader);
		const apiVersion = apiVersionMatch ? apiVersionMatch[1] : '';
		let attributeMatch: RegExpExecArray | null;

		httpAttribute.lastIndex = 0;
		while ((attributeMatch = httpAttribute.exec(classBody)) !== null) {
			const method = attributeMatch[1].replace(/^Http/, '').toUpperCase() as HttpMethod;
			const argument = attributeMatch[2] || '';
			const explicitRoute = /^(?:\s*"([^"]*)"|\s*nameof\((\w+)\))/.exec(argument);
			const routeAttribute = /\[\s*Route(?:Attribute)?\s*\(\s*"([^"]*)"\s*\)\s*\]/i.exec(
				classBody.slice(attributeMatch.index + attributeMatch[0].length, attributeMatch.index + attributeMatch[0].length + 250)
			);
			const route = explicitRoute
				? (explicitRoute[1] || explicitRoute[2] || '')
				: (routeAttribute ? routeAttribute[1] : '');
			const hasActionRoute = Boolean(explicitRoute || routeAttribute);
			const following = classBody.slice(attributeMatch.index + attributeMatch[0].length);
			const signature = methodSignature.exec(following);
			if (!signature) {
				continue;
			}

			const actionName = signature[1];
			const actionRoute = hasActionRoute ? route : classRoute ? '' : `${controllerName}/${actionName}`;
			const resolvedClassRoute = classRoute
				.replace(/\[controller\]/gi, controllerName)
				.replace(/\[action\]/gi, actionName)
				.replace(/\{version:apiVersion\}/gi, apiVersion);
			const resolvedActionRoute = actionRoute
				.replace(/\[controller\]/gi, controllerName)
				.replace(/\[action\]/gi, actionName)
				.replace(/\{version:apiVersion\}/gi, apiVersion);
			const combinedRoute = resolvedActionRoute.startsWith('/') || resolvedActionRoute.startsWith('~/')
				? resolvedActionRoute.replace(/^~?\//, '')
				: [resolvedClassRoute, resolvedActionRoute].filter(Boolean).join('/');
			const endpointPath = `/${combinedRoute.replace(/^\/+|\/+$/g, '')}` || '/';
			const normalizedSource = sourcePath.replace(/\\/g, '/');

			endpoints.push({
				id: crypto.createHash('sha1').update(`${normalizedSource}|${method}|${endpointPath}`).digest('hex'),
				method,
				path: endpointPath,
				source: sourcePath
			});
		}
		controllerPattern.lastIndex = closeBrace + 1;
	}

	return endpoints;
}

function findPreviousClosingBrace(source: string, endIndex: number): number {
	let previousClosingBrace = -1;
	let inString = false;
	let inCharacter = false;
	let inLineComment = false;
	let inBlockComment = false;
	let escaped = false;

	for (let index = 0; index < endIndex; index += 1) {
		const character = source[index];
		const nextCharacter = source[index + 1];

		if (inLineComment) {
			if (character === '\n') {
				inLineComment = false;
			}
			continue;
		}
		if (inBlockComment) {
			if (character === '*' && nextCharacter === '/') {
				inBlockComment = false;
				index += 1;
			}
			continue;
		}
		if (inString || inCharacter) {
			if (escaped) {
				escaped = false;
			} else if (character === '\\') {
				escaped = true;
			} else if ((inString && character === '"') || (inCharacter && character === '\'')) {
				inString = false;
				inCharacter = false;
			}
			continue;
		}
		if (character === '/' && nextCharacter === '/') {
			inLineComment = true;
			index += 1;
		} else if (character === '/' && nextCharacter === '*') {
			inBlockComment = true;
			index += 1;
		} else if (character === '"') {
			inString = true;
		} else if (character === '\'') {
			inCharacter = true;
		} else if (character === '}') {
			previousClosingBrace = index;
		}
	}

	return previousClosingBrace;
}

function findMatchingBrace(source: string, openingIndex: number): number {
	let depth = 0;
	let inString = false;
	let escaped = false;

	for (let index = openingIndex; index < source.length; index += 1) {
		const character = source[index];
		if (inString) {
			if (escaped) {
				escaped = false;
			} else if (character === '\\') {
				escaped = true;
			} else if (character === '"') {
				inString = false;
			}
			continue;
		}
		if (character === '"') {
			inString = true;
		} else if (character === '{') {
			depth += 1;
		} else if (character === '}' && --depth === 0) {
			return index;
		}
	}

	return -1;
}

export class SmokeTestViewProvider implements vscode.WebviewViewProvider {
	private view?: vscode.WebviewView;
	private readonly projects: ProjectInfo[];
	private activeProject?: ProjectInfo;

	constructor(private readonly context: vscode.ExtensionContext) {
		this.projects = (vscode.workspace.workspaceFolders || []).map((folder) => ({
			id: crypto.createHash('sha1').update(folder.uri.toString()).digest('hex'),
			name: folder.name,
			uri: folder.uri
		}));
	}

	resolveWebviewView(webviewView: vscode.WebviewView): void {
		this.view = webviewView;
		webviewView.webview.options = { enableScripts: true };
		webviewView.webview.html = this.getHtml(webviewView.webview);
		webviewView.webview.onDidReceiveMessage((message: WebviewMessage) => {
			void this.handleMessage(message).catch((error: unknown) => this.showError(error));
		}, undefined, this.context.subscriptions);

		if (this.projects.length > 0) {
			this.activeProject = this.projects[0];
			void this.sendProjectData();
		} else {
			void webviewView.webview.postMessage({ type: 'noProjects' });
		}
	}

	private async handleMessage(message: WebviewMessage): Promise<void> {
		if (message.type === 'refresh') {
			await this.sendProjectData();
			return;
		}
		if (message.type === 'selectProject') {
			this.activeProject = this.projects.find((project) => project.id === message.projectId);
			await this.sendProjectData();
			return;
		}
		const project = this.activeProject;
		if (!project) {
			return;
		}

		const settings = await this.getSettings(project);
		if (message.type === 'saveBaseUrl') {
			settings.baseUrl = message.baseUrl.trim();
			await this.saveSettings(project, settings);
			this.postMessage({ type: 'saved' });
		} else if (message.type === 'saveRequest') {
			settings.requests[message.endpointId] = message.request;
			await this.saveSettings(project, settings);
		} else if (message.type === 'runRequest') {
			settings.requests[message.endpointId] = message.request;
			await this.saveSettings(project, settings);
			await this.runRequest(settings.baseUrl, message.endpointId, message.request);
		}
	}

	private async sendProjectData(): Promise<void> {
		const project = this.activeProject;
		if (!project) {
			return;
		}

		try {
			const settings = await this.getSettings(project);
			const files = await vscode.workspace.findFiles(
				new vscode.RelativePattern(project.uri, '**/*.cs'),
				'**/{bin,obj,.git}/**'
			);
			const endpoints: ApiEndpoint[] = [];
			for (const file of files) {
				const content = await vscode.workspace.fs.readFile(file);
				const relativePath = path.relative(project.uri.fsPath, file.fsPath);
				endpoints.push(...parseControllerEndpoints(Buffer.from(content).toString('utf8'), relativePath));
			}
			this.postMessage({
				type: 'projectData',
				projectId: project.id,
				projectName: project.name,
				projects: this.projects.map(({ id, name }) => ({ id, name })),
				baseUrl: settings.baseUrl,
				endpoints,
				requests: settings.requests
			});
		} catch (error) {
			this.showError(error);
		}
	}

	private async runRequest(baseUrl: string, endpointId: string, request: SavedRequest): Promise<void> {
		if (!baseUrl.trim()) {
			this.postMessage({ type: 'requestResult', endpointId, error: 'Save a base URL before sending requests.' });
			return;
		}
		try {
			const parsedBody = request.body.trim() ? JSON.parse(request.body) : undefined;
			const url = `${baseUrl.replace(/\/+$/, '')}/${request.path.replace(/^\/+/, '')}`;
			const headers = toObject(request.headers);
			if (!Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')) {
				headers['Content-Type'] = 'application/json';
			}
			const params = toObject(request.params);
			const response = await axios.request({
				url,
				method: request.method,
				headers,
				params,
				data: parsedBody,
				validateStatus: () => true
			});
			this.postMessage({
				type: 'requestResult',
				endpointId,
				status: response.status,
				statusText: response.statusText,
				body: formatResponse(response.data)
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.postMessage({ type: 'requestResult', endpointId, error: message });
		}
	}

	private async getSettings(project: ProjectInfo): Promise<ProjectSettings> {
		const key = `smokeTests.${project.id}`;
		const storedSettings = await this.context.secrets.get(key);
		return storedSettings === undefined
			? { baseUrl: '', requests: {} }
			: JSON.parse(storedSettings) as ProjectSettings;
	}

	private async saveSettings(project: ProjectInfo, settings: ProjectSettings): Promise<void> {
		const key = `smokeTests.${project.id}`;
		await this.context.secrets.store(key, JSON.stringify(settings));
	}

	private postMessage(message: unknown): void {
		if (this.view) {
			void this.view.webview.postMessage(message);
		}
	}

	private showError(error: unknown): void {
		const message = error instanceof Error ? error.message : String(error);
		this.postMessage({ type: 'extensionError', error: message });
	}

	private getHtml(webview: vscode.Webview): string {
		const nonce = crypto.randomBytes(16).toString('base64');
		const cspSource = webview.cspSource;
		return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
body{padding:10px;color:var(--vscode-foreground);font-family:var(--vscode-font-family);font-size:var(--vscode-font-size)}
input,textarea,select,button{box-sizing:border-box;font:inherit;color:var(--vscode-input-foreground);background:var(--vscode-input-background);border:1px solid var(--vscode-input-border,var(--vscode-panel-border));padding:5px}
input,textarea,select{width:100%;margin:4px 0}
button{cursor:pointer;color:var(--vscode-button-foreground);background:var(--vscode-button-background);border:0}
button:hover{background:var(--vscode-button-hoverBackground)}
.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 16px 20px 20px;gap:4px;align-items:center}
.row input{min-width:0}.row input[type=checkbox]{width:14px;height:14px;margin:0;justify-self:center}
.row button{width:20px;height:20px;min-width:20px;padding:0;line-height:18px;font-size:13px}
.section{margin:12px 0}.endpoint{border-top:1px solid var(--vscode-panel-border);padding:8px 0}
.endpoint summary{cursor:pointer;font-weight:600}.method{display:inline-block;min-width:55px;color:var(--vscode-textLink-foreground)}
.muted{color:var(--vscode-descriptionForeground);font-size:.9em}.result{white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:auto}
.danger{color:var(--vscode-errorForeground)}
</style>
</head>
<body>
<div id="app">Scanning workspace for API endpoints…</div>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const app = document.getElementById('app');
let projectData;
let saveTimer;
function el(tag, attrs, text){const node=document.createElement(tag);Object.keys(attrs||{}).forEach(k=>{if(k==='className')node.className=attrs[k];else node.setAttribute(k,attrs[k]);});if(text!==undefined)node.textContent=text;return node;}
function send(type, data){vscode.postMessage(Object.assign({type},data||{}));}
function valuesFrom(container){return Array.from(container.querySelectorAll('.row')).map(row=>({key:row.querySelector('.key').value,value:row.querySelector('.value').value,enabled:row.querySelector('.enabled').checked}));}
function addPair(container, item){const row=el('div',{className:'row'});const key=el('input',{className:'key',placeholder:'Key'});key.value=item.key||'';const value=el('input',{className:'value',placeholder:'Value'});value.value=item.value||'';const enabled=el('input',{className:'enabled',type:'checkbox'});enabled.checked=item.enabled!==false;const add=el('button',{className:'pair-action'},'+');add.type='button';add.setAttribute('aria-label','Add row');add.addEventListener('click',()=>{addPair(container,{key:'',value:'',enabled:true});queueSave({target:container});});const remove=el('button',{className:'pair-action'},'×');remove.type='button';remove.setAttribute('aria-label','Remove row');remove.addEventListener('click',()=>{row.remove();queueSave({target:container});});row.append(key,value,enabled,add,remove);container.appendChild(row);[key,value,enabled].forEach(input=>input.addEventListener('input',queueSave));enabled.addEventListener('change',queueSave);}
function requestObject(card){return{method:card.dataset.method,path:card.querySelector('.endpoint-path').value,headers:valuesFrom(card.querySelector('.headers')),params:valuesFrom(card.querySelector('.params')),body:card.querySelector('.body').value};}
function queueSave(event){const card=event&&event.target.closest('.endpoint');if(!card)return;clearTimeout(saveTimer);saveTimer=setTimeout(()=>send('saveRequest',{endpointId:card.dataset.id,request:requestObject(card)}),250);}
function pairSection(title,className,items){const section=el('div',{className:'section'});section.appendChild(el('strong',{},title));const list=el('div',{className:className});const defaultItems=className==='headers'?[{key:'Content-Type',value:'application/json',enabled:true}]:[{key:'',value:'',enabled:true}];(items&&items.length?items:defaultItems).forEach(item=>addPair(list,item));section.appendChild(list);return section;}
function render(data){projectData=data;app.replaceChildren();if(data.projects.length>1){const select=el('select');data.projects.forEach(p=>{const option=el('option',{value:p.id},p.name);option.selected=p.id===data.projectId;select.appendChild(option);});select.addEventListener('change',()=>send('selectProject',{projectId:select.value}));app.appendChild(select);}
app.appendChild(el('h3',{},'API Smoke Tests'));const refresh=el('button',{},'Refresh endpoints');refresh.addEventListener('click',()=>send('refresh'));app.appendChild(refresh);const base=el('input',{type:'url',placeholder:'https://localhost:5001'});base.value=data.baseUrl||'';const baseSave=el('button',{},'Save base URL');baseSave.addEventListener('click',()=>send('saveBaseUrl',{baseUrl:base.value}));app.append(base,baseSave);
const status=el('div',{className:'muted'});status.id='status';app.appendChild(status);
if(!data.endpoints.length){app.appendChild(el('p',{className:'muted'},'No ASP.NET controller endpoints found in this workspace. Add controller methods with [HttpGet], [HttpPost], [HttpPut], [HttpDelete], [HttpPatch], [HttpHead], or [HttpOptions] attributes.'));return;}
app.appendChild(el('h4',{},'Discovered endpoints ('+data.endpoints.length+')'));data.endpoints.forEach(endpoint=>{const saved=data.requests[endpoint.id]||{method:endpoint.method,path:endpoint.path,headers:[],params:[],body:''};const card=el('details',{className:'endpoint'});card.dataset.id=endpoint.id;card.dataset.method=saved.method||endpoint.method;const summary=el('summary');summary.append(el('span',{className:'method'},endpoint.method),document.createTextNode(endpoint.path));card.appendChild(summary);card.appendChild(el('div',{className:'muted'},endpoint.source));
const pathInput=el('input',{className:'endpoint-path',placeholder:'/route/{id}'});pathInput.value=saved.path||endpoint.path;card.appendChild(el('label',{},'Request path'));card.appendChild(pathInput);
card.appendChild(pairSection('Headers','headers',saved.headers));card.appendChild(pairSection('Query params','params',saved.params));
card.appendChild(el('label',{},'Body (JSON; optional for any method)'));const body=el('textarea',{className:'body',rows:'6',placeholder:'{"example": true}'});body.value=saved.body||'';card.appendChild(body);
const run=el('button',{},'Send request');run.type='button';const result=el('pre',{className:'result'});run.addEventListener('click',()=>{result.textContent='Sending…';send('runRequest',{endpointId:endpoint.id,request:requestObject(card)});});card.append(run,result);card.addEventListener('input',queueSave);card.addEventListener('change',queueSave);app.appendChild(card);});}
window.addEventListener('message',event=>{const message=event.data;if(message.type==='projectData')render(message);else if(message.type==='noProjects')app.textContent='Open a workspace folder to discover and test API endpoints.';else if(message.type==='extensionError'){const status=document.getElementById('status');if(status)status.textContent='Could not load endpoints: '+message.error;else app.textContent='Could not load endpoints: '+message.error;}else if(message.type==='saved'){const status=document.getElementById('status');if(status)status.textContent='Base URL saved for this project.';}else if(message.type==='requestResult'){const card=app.querySelector('[data-id="'+CSS.escape(message.endpointId)+'"]');if(card){const output=card.querySelector('.result');output.className='result'+(message.error?' danger':'');output.textContent=message.error?'Request failed: '+message.error:'HTTP '+message.status+' '+message.statusText+'\\n\\n'+message.body;}}});
</script>
</body>
</html>`;
	}
}

function toObject(items: KeyValue[]): { [key: string]: string } {
	const result: { [key: string]: string } = {};
	(items || []).forEach((item) => {
		if (item.enabled && item.key.trim()) {
			result[item.key.trim()] = item.value;
		}
	});
	return result;
}

function formatResponse(data: unknown): string {
	if (typeof data === 'string') {
		return data;
	}
	try {
		return JSON.stringify(data, null, 2);
	} catch {
		return String(data);
	}
}
