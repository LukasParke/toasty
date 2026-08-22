import { beforeEach, describe, expect, it } from "vitest"
import { WorkspaceStore } from "./workspace.svelte"
import type { HttpMethod } from "./types"

let store: WorkspaceStore

beforeEach(() => {
	store = new WorkspaceStore()
	store.flush()
})

const docId = () => Object.keys(store.documents)[0]

describe("store regressions", () => {
	it("caps undo history at 100 entries", () => {
		for (let index = 0; index < 130; index += 1) {
			store.txn(`Edit ${index}`, () => {
				store.renameComponent(Object.keys(store.components)[0], `Name${index}`)
			})
			store.flush()
		}
		expect(store.past.length).toBe(100)
	})

	it("clears the redo stack after a fresh edit", () => {
		store.addComponent(docId(), "A", { kind: "string" })
		store.addComponent(docId(), "B", { kind: "boolean" })
		store.flush()

		store.undo()
		expect(store.canRedo).toBe(true)

		store.addComponent(docId(), "C", { kind: "null" })
		store.flush()
		expect(store.canRedo).toBe(false)
	})

	it("discards a pending burst when fn throws, without touching history", () => {
		const historyBefore = store.past.length
		expect(() =>
			store.txn("Boom", () => {
				throw new Error("kaboom")
			}),
		).toThrow("kaboom")
		expect(store.past.length).toBe(historyBefore)
		expect(store.pending).toBeNull()
	})

	it("attach/detach parameters on operations, idempotently", () => {
		const parameterId = store.addParameter(docId(), { name: "page", in: "query", required: false, value: { kind: "number" } })
		const operationId = Object.keys(store.operations)[0]
		store.flush()

		store.attachParameter(operationId, parameterId)
		store.flush()
		expect(store.operations[operationId].parameterIds).toContain(parameterId)

		store.attachParameter(operationId, parameterId)
		store.flush()
		expect(store.operations[operationId].parameterIds.filter((id) => id === parameterId)).toHaveLength(1)

		store.detachParameter(operationId, parameterId)
		store.flush()
		expect(store.operations[operationId].parameterIds).not.toContain(parameterId)
	})

	it("deleting a parameter scrubs it from every operation", () => {
		const parameterId = store.addParameter(docId(), { name: "q", in: "query", required: false, value: { kind: "string" } })
		const operationId = Object.keys(store.operations)[0]
		store.attachParameter(operationId, parameterId)
		store.flush()

		store.deleteParameter(parameterId)
		store.flush()
		expect(store.parameters[parameterId]).toBeUndefined()
		expect(store.operations[operationId].parameterIds).not.toContain(parameterId)
	})

	it("deleting a path removes its operations and open tabs", () => {
		const pathId = Object.keys(store.paths)[0]
		const operationIds = Object.values(store.paths[pathId].operationIds).filter(Boolean) as string[]
		store.openEntity(pathId)
		for (const operationId of operationIds) store.openEntity(operationId)
		store.flush()

		store.deletePath(pathId)
		store.flush()
		expect(store.paths[pathId]).toBeUndefined()
		for (const operationId of operationIds) expect(store.operations[operationId]).toBeUndefined()
		expect(store.openTabIds).not.toContain(pathId)
		for (const operationId of operationIds) expect(store.openTabIds).not.toContain(operationId)
	})

	it("usageCount counts operation request and response slots", () => {
		const targetId = store.addComponent(docId(), "Slot", { kind: "string" })
		const operationId = Object.keys(store.operations)[0]
		store.flush()

		const operation = store.operations[operationId]
		store.updateOperation(operationId, {
			requestBody: { required: true, content: { "application/json": { value: { kind: "ref", targetId } } } },
			responses: [
				...operation.responses,
				{ id: "res_x", status: "200", description: "", content: { "application/json": { value: { kind: "ref", targetId } } } },
			],
		})
		store.flush()
		expect(store.usageCount(targetId)).toBe(2)
	})

	it("hydrate restores tabs and active document", () => {
		const petId = Object.keys(store.components)[0]
		store.openEntity(petId)
		store.flush()
		const exported = JSON.stringify(store.exportForStorage())

		const fresh = new WorkspaceStore()
		fresh.loadSeed()
		fresh.openTabIds = []
		expect(fresh.hydrate("garbage")).toBe(false)
		expect(fresh.hydrate(exported)).toBe(true)
		expect(fresh.selectedId).toBe(petId)
		expect(fresh.openTabIds).toContain(petId)
	})

	it("createDocument derives a human title from the file name", () => {
		const id = store.createDocument("my-cool_api.yaml")
		store.flush()
		expect(store.documents[id].info.title).toBe("My Cool Api")
	})

	it("setDocumentField patches one field immutably", () => {
		const documentId = docId()
		store.setDocumentField(documentId, "openApiVersion", "2.0", "downgrade")
		store.flush()
		expect(store.documents[documentId].openApiVersion).toBe("2.0")
	})

	it("closeTab selects a neighbour tab", () => {
		const componentIds = Object.keys(store.components).slice(0, 3)
		for (const id of componentIds) store.openEntity(id)
		store.select(componentIds[1])

		store.closeTab(componentIds[1])
		expect(store.selectedId).toBe(componentIds[2])
	})

	it("adding the same HTTP method twice is a silent no-op", () => {
		const pathId = Object.keys(store.paths)[0]
		const before = Object.keys(store.operations).length
		store.addOperation(pathId, "get")
		store.flush()
		expect(Object.keys(store.operations).length).toBe(before)
	})

	it("supports every HTTP method on one path", () => {
		const pathId = Object.keys(store.paths)[0]
		const methods: HttpMethod[] = ["get", "post", "put", "patch", "delete"]
		for (const method of methods) store.addOperation(pathId, method)
		store.flush()
		expect(Object.keys(store.paths[pathId].operationIds)).toHaveLength(methods.length)
	})
})
