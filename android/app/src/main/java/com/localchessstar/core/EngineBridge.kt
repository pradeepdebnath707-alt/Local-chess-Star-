package com.localchessstar.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.UUID

/**
 * Versioned JSON-RPC 2.0 bridge between Native Android (Kotlin/Java)
 * and the isolated pure TypeScript Local Chess Star Core Engine.
 */
interface JsEngineRuntime {
    suspend fun evaluateJsonRpc(payload: String): String
}

class EngineBridge(
    private val runtime: JsEngineRuntime,
    private val contractVersion: String = "1.0.0"
) {
    suspend fun dispatch(method: String, params: JSONObject): JSONObject = withContext(Dispatchers.Default) {
        val request = JSONObject().apply {
            put("jsonrpc", "2.0")
            put("id", UUID.randomUUID().toString())
            put("version", contractVersion)
            put("method", method)
            put("params", params)
        }
        val raw = runtime.evaluateJsonRpc(request.toString())
        val response = JSONObject(raw)
        if (response.has("error") && !response.isNull("error")) {
            val err = response.getJSONObject("error")
            throw IllegalStateException("Engine RPC ${err.optInt("code")}: ${err.optString("message")}")
        }
        response.optJSONObject("result") ?: JSONObject()
    }
}
