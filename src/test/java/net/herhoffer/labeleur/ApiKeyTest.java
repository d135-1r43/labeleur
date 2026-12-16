package net.herhoffer.labeleur;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;
import net.herhoffer.labeleur.account.ApiKeys;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.startsWith;

@QuarkusTest
class ApiKeyTest
{
	@Inject
	ApiKeys keys;

	@Test
	@TestSecurity(user = "keys-a")
	void makesListsAndRevokesKeys()
	{
		String id = given().contentType(ContentType.JSON).body("{\"name\": \"oc2 bridge\"}")
			.post("/api/settings/api-keys").then()
			.statusCode(200)
			.body("key", startsWith("lbl_"))
			.body("name", equalTo("oc2 bridge"))
			.extract().path("id");
		given().get("/api/settings/api-keys").then()
			.statusCode(200)
			.body("id", hasItem(id))
			// The secret is shown once, when the key is made.
			.body("[0]", not(hasKey("key")))
			.body("[0]", not(hasKey("hash")))
			.body("[0].prefix", startsWith("lbl_"));
		given().delete("/api/settings/api-keys/" + id).then().statusCode(204);
		given().delete("/api/settings/api-keys/" + id).then().statusCode(404);
		given().contentType(ContentType.JSON).body("{\"name\": \" \"}").post("/api/settings/api-keys").then().statusCode(400);
	}

	@Test
	void aKeyActsAsItsOwner()
	{
		String key = keys.create("keys-b", "script").secret();
		String body = """
			{"assetTag": "NL-777001", "name": "Keyed drill", "category": "Tools", "location": "Bench"}
			""";
		given().auth().oauth2(key).contentType(ContentType.JSON).body(body).put("/api/records/inventory/inv-key-1").then()
			.statusCode(200)
			.body("id", equalTo("inv-key-1"));
		given().auth().oauth2(key).get("/api/records/inventory").then()
			.statusCode(200)
			.body("id", hasItem("inv-key-1"));
		given().auth().oauth2(key).get("/api/me").then().body("id", equalTo("keys-b"));
		given().get("/api/settings/api-keys").then().statusCode(401);
	}

	@Test
	void aKeyCannotManageKeys()
	{
		String key = keys.create("keys-c", "script").secret();
		given().auth().oauth2(key).get("/api/settings/api-keys").then().statusCode(403);
		given().auth().oauth2(key).contentType(ContentType.JSON).body("{\"name\": \"more\"}").post("/api/settings/api-keys").then().statusCode(403);
	}

	@Test
	void unknownAndRevokedKeysGetA401()
	{
		given().auth().oauth2("lbl_not-a-key").get("/api/records/inventory").then()
			.statusCode(401)
			.header("WWW-Authenticate", startsWith("Bearer"));
		ApiKeys.Created c = keys.create("keys-d", "gone");
		given().auth().oauth2(c.secret()).get("/api/records/inventory").then().statusCode(200);
		keys.revoke("keys-d", c.key().id);
		given().auth().oauth2(c.secret()).get("/api/records/inventory").then().statusCode(401);
	}

	@Test
	void aKeyOpensTheMcpServer()
	{
		String key = keys.create("keys-e", "assistant").secret();
		given().auth().oauth2(key).contentType("application/json").accept("application/json, text/event-stream")
			.body("""
				{"jsonrpc": "2.0", "id": 1, "method": "initialize",
				 "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "1"}}}
				""")
			.post("/mcp").then()
			.statusCode(200)
			.header("Mcp-Session-Id", notNullValue());
	}
}
