package net.herhoffer.labeleur;

import java.util.List;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;

@QuarkusTest
class AccountTest
{
	@Test
	void signedOutRequestsAreRefused()
	{
		given().get("/api/records/contacts").then().statusCode(401);
		given().get("/api/me").then().statusCode(401);
	}

	@Test
	void signingInAndRecordLinksNeedASession()
	{
		given().redirects().follow(false).get("/login").then().statusCode(401);
		given().redirects().follow(false).get("/register").then().statusCode(401);
		given().redirects().follow(false).get("/r/inventory/i1").then().statusCode(401);
	}

	@Test
	void theLandingAndLegalPagesArePublic()
	{
		// The UI isn't built in tests, so / has nothing to serve, but nothing
		// refuses it either.
		for (String page : List.of("/", "/impressum", "/datenschutz"))
			given().redirects().follow(false).get(page).then().statusCode(not(equalTo(401)));
	}

	@Test
	@TestSecurity(user = "carol")
	void aNewUserStartsWithTheSamples()
	{
		given().get("/api/me").then().statusCode(200).body("id", equalTo("carol")).body("logoutUrl", equalTo("/logout"));
		given().get("/api/records/inventory").then().statusCode(200).body("size()", greaterThan(10));
		given().get("/api/brands").then().statusCode(200).body("name", hasItem("Nordlicht Manufaktur GmbH")).body("[0].default", equalTo(true));
	}

	@Test
	@TestSecurity(user = "dave")
	void eachUserSeesOnlyTheirOwnRecords()
	{
		given().contentType(ContentType.JSON).body("{\"title\": \"Dave's shelf\", \"subtitle\": \"\"}").put("/api/records/signs/sig-dave").then().statusCode(200);
		given().contentType(ContentType.JSON).body("{\"title\": \"Dave's t1\", \"subtitle\": \"\"}").put("/api/records/signs/t1").then().statusCode(200);
		given().get("/api/records/signs").then().body("title", hasItem("Dave's shelf"));
	}

	@Test
	@TestSecurity(user = "erin")
	void anotherUsersRecordsStayInvisible()
	{
		given().get("/api/records/signs").then()
			.statusCode(200)
			.body("title", not(hasItem("Dave's shelf")))
			.body("find { it.id == 't1' }.title", equalTo("Vorsicht, zerbrechlich"));
		// Same id as Dave's record, but Erin's own: deleting it leaves Dave's
		// alone.
		given().delete("/api/records/signs/sig-dave").then().statusCode(404);
	}

	@Test
	@TestSecurity(user = "heidi")
	void keepsBoxesAndTheirContents()
	{
		given().get("/api/records/boxes").then().statusCode(200).body("find { it.id == 'b2' }.items", hasItem("Shure SM58 (6)"));
		given().contentType(ContentType.JSON)
			.body("{\"title\": \"Merch\", \"items\": [\"Shirts\", \"Kartenleser\"]}")
			.put("/api/records/boxes/box-merch")
			.then()
			.statusCode(200);
		given().get("/api/records/boxes").then().body("find { it.id == 'box-merch' }.items", contains("Shirts", "Kartenleser"));
	}
}
