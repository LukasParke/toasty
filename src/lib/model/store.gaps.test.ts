import { beforeEach, describe, expect, it } from "vitest"
import { WorkspaceStore } from "./workspace.svelte"
import type { HttpMethod } from "./types"

let store: WorkspaceStore

beforeEach(() => {
	store = new WorkspaceStore()
	store.flush()
})

const docId = () => Object.keys(store.documents)[0]

describe("store guard and branch coverage", () => {
	it("no-ops every mutator against unknown ids", () => {
		const snapshot = JSON.stringify(store.exportForStorage())
		store.renameComponent("nope", "x")
		store.setComponentValue("nope", { kind: "string" })
		store.deleteComponent("nope")
		store.updatePath("nope", { path: "/x" })
		store.deletePath("nope")
		store.updateOperation("nope", { summary: "x" })
		store.deleteOperation("nope")
		store.updateParameter("nope", { name: "x" })
		store.deleteParameter("nope")
		store.attachParameter("nope", "nope")
		store.detachParameter("nope", "nope")
		store.setInfo("nope", { title: "x" })
		store.setDocumentField("nope", "servers", [], "nope")
		store.flush()
		expect(JSON.stringify(store.exportForStorage())).toBe(snapshot)
	})

	it("addOperation guards against missing paths and duplicate methods", () => {
		expect(store.addOperation("nope", "get")).toBeTruthy()
		store.flush()
		const pathId = store.addPath(docId(), "/fresh")
		const first = store.addOperation(pathId, "post")
		store.flush()
		store.addOperation(pathId, "post") // duplicate is a silent no-op
		store.flush()
		expect(store.paths[pathId].operationIds.post).toBe(first)
	})

	it("closeTab ignores ids that are not open", () => {
		store.closeTab("nope")
		store.flush()
		expect(store.openTabIds).toEqual([])
	})

	it("select(null) clears the selection", () => {
		store.openEntity(Object.keys(store.components)[0])
		store.select(null)
		expect(store.selectedId).toBeNull()
	})

	it("deleteDocument tolerates unknown ids", () => {
		store.deleteDocument("nope")
		store.flush()
		expect(Object.keys(store.documents).length).toBeGreaterThan(0)
	})

	it("deleteDocument keeps other documents' tabs intact", () => {
		const otherId = store.createDocument("other.yaml")
		const componentId = store.addComponent(otherId, "Other", { kind: "string" })
		store.openEntity(componentId)
		store.flush()

		store.deleteDocument(docId())
		store.flush()
		expect(store.openTabIds).toContain(componentId)
		expect(store.activeDocId).toBe(otherId)
	})

	it("usageCount returns 0 for unknown entities", () => {
		expect(store.usageCount("nope")).toBe(0)
	})

	it("undo and redo are safe when stacks are empty", () => {
		expect(store.canUndo).toBe(false)
		store.undo()
		store.redo()
		expect(store.past).toHaveLength(0)
		expect(store.future).toHaveLength(0)
	})

	it("flush without a pending burst is a no-op", () => {
		store.flush()
		expect(store.past).toHaveLength(0)
	})

	it("updateParameter can flip required and description together", () => {
		const parameterId = store.addParameter(docId(), { name: "q", in: "query", required: false, value: { kind: "string" } })
		store.flush()
		store.updateParameter(parameterId, { required: true, description: "needed" }, "Update q")
		store.flush()
		expect(store.parameters[parameterId]).toMatchObject({ required: true, description: "needed" })
	})

	it("every method chip survives deleteOperation on the last method", () => {
		const pathId = Object.keys(store.paths)[0]
		const methods: HttpMethod[] = ["get", "post"]
		for (const method of methods) store.addOperation(pathId, method)
		store.flush()
		const operationId = store.paths[pathId].operationIds.post!
		store.deleteOperation(operationId)
		store.flush()
		expect(store.paths[pathId].operationIds.post).toBeUndefined()
	})
})
