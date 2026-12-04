import { test, expect, type Page } from '@playwright/test'

const offProduct = {
  code: '8410000000001',
  status: 1,
  product: {
    code: '8410000000001',
    product_name: 'Copos de trigo integral',
    brands: 'Marca Prueba',
    serving_quantity: 30,
    serving_size: '30 g',
    nutriments: { 'energy-kcal_100g': 360, proteins_100g: 10, carbohydrates_100g: 70, fat_100g: 2, fiber_100g: 9 },
  },
}

async function setup(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  // Never hit the real Open Food Facts from tests.
  await page.route('https://search.openfoodfacts.org/**', (r) =>
    r.fulfill({ json: { hits: [{ ...offProduct.product }] } }),
  )
  await page.route('https://world.openfoodfacts.org/api/v2/product/**', (r) =>
    r.request().url().includes('8410000000001') ? r.fulfill({ json: offProduct }) : r.fulfill({ status: 404, json: { status: 0 } }),
  )
  await page.route('https://world.openfoodfacts.org/cgi/**', (r) => r.fulfill({ json: { products: [] } }))
  await page.goto('/')
  return errors
}

async function addBasic(page: Page, meal: string, query: string, pick: RegExp, amount?: string) {
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: `Añadir a ${meal}` }).click()
  await page.getByRole('searchbox', { name: 'Buscar alimento' }).fill(query)
  await page.getByRole('button', { name: pick }).first().click()
  if (amount) await page.getByRole('textbox', { name: 'Cantidad' }).fill(amount)
  await page.getByRole('dialog', { name: /./ }).last().getByRole('button', { name: `Añadir a ${meal}` }).click()
}

test('F01 log a basic food from search and see totals', async ({ page }) => {
  const errors = await setup(page)
  await addBasic(page, 'Comida', 'arroz blanco coc', /Arroz blanco cocido/)
  // 1 plato = 200 g = 260 kcal
  const comida = page.getByRole('region', { name: 'Comida' })
  await expect(comida.getByText('Arroz blanco cocido')).toBeVisible()
  await expect(comida.getByText('260 kcal')).toBeVisible()
  await expect(page.getByRole('img', { name: /260 de .* kcal/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('F01 edit amount and delete an entry', async ({ page }) => {
  await setup(page)
  await addBasic(page, 'Cena', 'platano', /Plátano/, '2')
  const cena = page.getByRole('region', { name: 'Cena' })
  await expect(cena.getByText('214 kcal')).toBeVisible() // 240 g * 0.89
  await cena.getByRole('button', { name: /Plátano/ }).click()
  await page.getByRole('spinbutton', { name: /Cantidad/ }).fill('100')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(cena.getByText('89 kcal')).toBeVisible()
  await cena.getByRole('button', { name: /Plátano/ }).click()
  await page.getByRole('button', { name: 'Quitar' }).click()
  await expect(cena.getByText('Plátano')).toHaveCount(0)
})

test('F01 online search result can be logged and becomes recent', async ({ page }) => {
  const errors = await setup(page)
  await page.getByRole('button', { name: 'Añadir a Desayuno' }).click()
  await page.getByRole('searchbox', { name: 'Buscar alimento' }).fill('copos trigo')
  await page.getByRole('button', { name: /Copos de trigo integral/ }).click()
  await page.getByRole('dialog').last().getByRole('button', { name: 'Añadir a Desayuno' }).click()
  await expect(page.getByRole('region', { name: 'Desayuno' }).getByText('108 kcal')).toBeVisible() // 30 g
  // F03: re-log from Recientes
  await page.getByRole('button', { name: 'Añadir a Snacks' }).click()
  await page.getByRole('button', { name: /Copos de trigo integral/ }).click()
  await page.getByRole('dialog').last().getByRole('button', { name: 'Añadir a Snacks' }).click()
  await expect(page.getByRole('region', { name: 'Snacks' }).getByText('108 kcal')).toBeVisible()
  expect(errors).toEqual([])
})

test('F02 barcode typed by hand: found and not found', async ({ page, context }) => {
  await context.grantPermissions([])
  await setup(page)
  await page.getByRole('button', { name: 'Añadir a Desayuno' }).click()
  await page.getByRole('button', { name: 'Escanear código de barras' }).click()
  await page.getByRole('textbox', { name: 'Código de barras' }).fill('8410000000001')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Copos de trigo integral' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Copos de trigo integral' }).getByRole('button', { name: 'Cerrar' }).click()
  // unknown code opens the create form prefilled with the barcode
  await page.getByRole('button', { name: 'Escanear código de barras' }).click()
  await page.getByRole('textbox', { name: 'Código de barras' }).fill('1234567890128')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Crear alimento' })).toBeVisible()
  await expect(page.getByLabel(/Código de barras/)).toHaveValue('1234567890128')
  await page.getByLabel('Nombre', { exact: true }).fill('Barrita casera')
  await page.getByLabel(/Proteína/).fill('10')
  await page.getByLabel(/Carbohidratos/).fill('50')
  await page.getByLabel(/Grasa \(g\)/).fill('20')
  await page.getByRole('button', { name: 'Guardar alimento' }).click()
  await expect(page.getByRole('dialog', { name: 'Barrita casera' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Barrita casera' }).getByText('420', { exact: true }).first()).toBeVisible() // 4*10+4*50+9*20 per 100 g
})

test('F04 copy yesterday and saved meals', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Día anterior', exact: true }).click()
  await addBasic(page, 'Desayuno', 'leche semi', /Leche semidesnatada/)
  await addBasic(page, 'Desayuno', 'copos avena', /Copos de avena/)
  const des = page.getByRole('region', { name: 'Desayuno' })
  await expect(des.getByText('267 kcal')).toBeVisible() // 115 + 152
  page.once('dialog', (d) => d.accept('Desayuno de diario'))
  await page.getByRole('button', { name: 'Opciones de Desayuno' }).click()
  await page.getByRole('menuitem', { name: 'Guardar como comida' }).click()
  await page.getByRole('button', { name: 'Día siguiente' }).click()
  await page.getByRole('button', { name: 'Opciones de Desayuno' }).click()
  await page.getByRole('menuitem', { name: 'Copiar de ayer' }).click()
  await expect(des.getByText('267 kcal')).toBeVisible()
  // log the saved meal into dinner
  await page.getByRole('button', { name: 'Añadir a Cena' }).click()
  await page.getByRole('button', { name: 'Comidas guardadas' }).click()
  await page.getByRole('button', { name: /Desayuno de diario/ }).click()
  await page.getByRole('button', { name: /Añadir todo/ }).click()
  await expect(page.getByRole('region', { name: 'Cena' }).getByText('267 kcal')).toBeVisible()
})

test('F05 build a recipe and log a serving', async ({ page }) => {
  await setup(page)
  await page.getByRole('link', { name: 'Recetas' }).click()
  await page.getByRole('button', { name: 'Nueva' }).click()
  await page.getByLabel('Nombre').fill('Lentejas con verduras')
  await page.getByRole('spinbutton', { name: 'Raciones' }).fill('2')
  for (const [q, name, g] of [['lentejas coc', /Lentejas cocidas/, '400'], ['zanahoria', /Zanahoria/, '100']] as const) {
    await page.getByRole('button', { name: 'Añadir', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Buscar alimento' }).fill(q)
    await page.getByRole('button', { name }).first().click()
    await page.getByRole('combobox').last().selectOption('g')
    await page.getByRole('textbox', { name: 'Cantidad' }).fill(g)
    await page.getByRole('button', { name: 'Añadir ingrediente' }).click()
  }
  await expect(page.getByText(/^25[23]$/).first()).toBeVisible() // (464 + 41) / 2 = 252.5
  await page.getByRole('button', { name: 'Guardar receta' }).click()
  await page.getByRole('link', { name: 'Diario' }).click()
  await page.getByRole('button', { name: 'Añadir a Comida' }).click()
  await page.getByRole('button', { name: 'Recetas', exact: true }).click()
  await page.getByRole('button', { name: /Lentejas con verduras/ }).click()
  await page.getByRole('dialog').last().getByRole('button', { name: 'Añadir a Comida' }).click()
  await expect(page.getByRole('region', { name: 'Comida' }).getByText(/25[23] kcal/)).toBeVisible()
})

test('F07 set my own calorie and macro targets from the diary', async ({ page }) => {
  const errors = await setup(page)
  await page.getByRole('button', { name: /Cambiar objetivo/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Mi objetivo diario' })
  await sheet.getByRole('spinbutton', { name: 'Calorías diarias' }).fill('2100')
  await sheet.getByRole('button', { name: 'Gramos' }).click()
  await sheet.getByRole('spinbutton', { name: 'Proteína (g)' }).fill('160')
  await sheet.getByRole('spinbutton', { name: 'Carbos (g)' }).fill('210')
  await sheet.getByRole('spinbutton', { name: 'Grasa (g)' }).fill('70')
  await expect(sheet.getByText(/suman\s*2.?110\s*kcal/)).toBeVisible() // 640 + 840 + 630
  await sheet.getByRole('button', { name: 'Guardar objetivo' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('img', { name: /0 de 2.?100 kcal/ })).toBeVisible()
  await expect(page.getByText('0 / 160 g')).toBeVisible()
  await expect(page.getByText('0 / 70 g')).toBeVisible()
  // survives reload and shows in Ajustes
  await page.reload()
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await expect(page.getByRole('spinbutton', { name: 'Calorías diarias' })).toHaveValue('2100')
  await expect(page.getByRole('spinbutton', { name: 'Proteína (g)' })).toHaveValue('160')
  expect(errors).toEqual([])
})

test('F07 percentages must add up to 100', async ({ page }) => {
  await setup(page)
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Porcentaje' }).click()
  await page.getByRole('spinbutton', { name: 'Proteína %' }).fill('50')
  await expect(page.getByText('Los porcentajes suman 125. Deben sumar 100.')).toBeVisible()
  await page.getByRole('button', { name: 'Alto en proteína' }).click()
  await page.getByRole('spinbutton', { name: 'Calorías diarias' }).fill('2000')
  await expect(page.getByText('175 g proteína · 175 g carbohidratos · 67 g grasa')).toBeVisible()
  await page.getByRole('button', { name: 'Guardar objetivo' }).click()
  await page.getByRole('link', { name: 'Diario' }).click()
  await expect(page.getByText('0 / 175 g').first()).toBeVisible()
})

test('F07 calculator only changes the target when asked', async ({ page }) => {
  await setup(page)
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByRole('spinbutton', { name: 'Calorías diarias' }).fill('1900')
  await page.getByRole('button', { name: 'Guardar objetivo' }).click()
  const calc = page.getByRole('region', { name: 'Calculadora de calorías' })
  await calc.getByRole('combobox', { name: /^Sexo/ }).selectOption('female')
  await calc.getByRole('spinbutton', { name: 'Año de nacimiento' }).fill('1990')
  await calc.getByRole('spinbutton', { name: 'Altura (cm)' }).fill('165')
  await calc.getByRole('spinbutton', { name: 'Peso (kg)' }).fill('70')
  await calc.getByRole('combobox', { name: /^Actividad/ }).selectOption('moderate')
  await calc.getByRole('button', { name: 'Solo guardar datos' }).click()
  await expect(page.getByRole('spinbutton', { name: 'Calorías diarias' })).toHaveValue('1900')
  // 10*70 + 6.25*165 - 5*36 - 161 = 1390.25 * 1.55 = 2154.9 -> 2150
  await calc.getByRole('button', { name: /Usar 2.?150 kcal/ }).click()
  await expect(page.getByRole('spinbutton', { name: 'Calorías diarias' })).toHaveValue('2150')
})

test('F06 log weight', async ({ page }) => {
  const errors = await setup(page)
  await page.getByRole('link', { name: 'Progreso' }).click()
  await page.getByRole('textbox', { name: 'Kg' }).fill('69,4')
  await page.getByRole('button', { name: 'Guardar peso' }).click()
  await expect(page.getByRole('img', { name: /Peso: de 69,4 a 69,4 kg/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('data survives a reload (offline-first storage)', async ({ page }) => {
  await setup(page)
  await addBasic(page, 'Snacks', 'almendras', /Almendras/)
  await expect(page.getByRole('region', { name: 'Snacks' }).getByText('Almendras')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Snacks' }).getByText('Almendras')).toBeVisible()
})
