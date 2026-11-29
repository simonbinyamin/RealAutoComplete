import * as assert from 'assert';

// You can import and use all API from the 'vscode' module
// as well as import your extension to test it
import * as vscode from 'vscode';
import { parseControllerEndpoints } from '../../SmokeTestViewProvider';
// import * as myExtension from '../../extension';

suite('Extension Test Suite', () => {
	vscode.window.showInformationMessage('Start all tests.');

	test('Sample test', () => {
		assert.strictEqual(-1, [1, 2, 3].indexOf(5));
		assert.strictEqual(-1, [1, 2, 3].indexOf(0));
	});

	test('discovers controller routes and action HTTP methods', () => {
		const source = `
			[Route("api/[controller]")]
			public class ProductsController : ControllerBase
			{
				[HttpGet("{id}")]
				public IActionResult Get(int id) { return Ok(); }

				[HttpPost]
				public IActionResult Create() { return Ok(); }
			}`;
		const endpoints = parseControllerEndpoints(source, 'Controllers/ProductsController.cs');

		assert.deepStrictEqual(endpoints.map(({ method, path }) => ({ method, path })), [
			{ method: 'GET', path: '/api/Products/{id}' },
			{ method: 'POST', path: '/api/Products/Create' }
		]);
	});

	test('supports absolute action routes without the controller route prefix', () => {
		const source = `
			[Route("api/[controller]")]
			public class HealthController : ControllerBase
			{
				[HttpGet("/health")]
				public IActionResult Get() { return Ok(); }
			}`;

		assert.strictEqual(parseControllerEndpoints(source, 'HealthController.cs')[0].path, '/health');
	});
});
