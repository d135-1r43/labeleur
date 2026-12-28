package net.herhoffer.labeleur;

import java.util.Base64;

import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.restassured.http.ContentType;
import io.restassured.response.ValidatableResponse;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer.OrderAnnotation;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;

/** Each test is its own user. */
@QuarkusTest
@TestMethodOrder(OrderAnnotation.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class BrandResourceTest
{
	@Inject
	EntityManager em;

	/** The test database outlives a run: start these users from scratch. */
	@BeforeAll
	void forgetEarlierRuns()
	{
		QuarkusTransaction.requiringNew().run(() -> em.createNativeQuery("""
			do $$
			declare t text;
			begin
			  for t in select table_name from information_schema.columns where column_name = 'user_id' and table_schema = current_schema() loop
			    execute format('delete from %I where user_id like ''brand-%%''', t);
			  end loop;
			end $$""").executeUpdate());
	}

	@Test
	@TestSecurity(user = "brand-frank")
	void changesNameAndAddress()
	{
		given().contentType(ContentType.JSON)
			.body("{\"name\": \"Frank Feld\", \"address\": {\"street\": \"Hauptstraße\", \"houseNumber\": \"1\", \"postalCode\": \"10115\", \"city\": \"Berlin\", \"country\": \"DE\"}}")
			.put("/api/brands/main").then()
			.statusCode(200)
			.body("name", equalTo("Frank Feld"))
			// The logo is kept.
			.body("logoUpdatedAt", notNullValue());
		given().get("/api/brands").then().body("find { it.id == 'main' }.address.city", equalTo("Berlin"));
		given().contentType(ContentType.JSON).body("{\"name\": \"x\", \"address\": {\"country\": \"Germany\"}}").put("/api/brands/main").then().statusCode(400);
	}

	@Test
	@TestSecurity(user = "brand-mona")
	void aNewUserStartsWithASecondIdentityOnTheCases()
	{
		given().get("/api/brands").then()
			.statusCode(200)
			.body("id", contains("main", "band"))
			.body("name", contains("Nordlicht Manufaktur GmbH", "Kellerlicht"))
			.body("default", contains(true, false));
		given().get("/api/brands/band/logo").then().statusCode(200).contentType("image/svg+xml");
		given().get("/api/records/boxes").then().body("brandId", everyItem(equalTo("band")));

		// Samples restored after the identity was removed go to the default.
		given().delete("/api/brands/band").then().statusCode(204);
		given().post("/api/records/boxes/reset").then().statusCode(200).body("brandId", everyItem(equalTo("main")));
	}

	@Test
	@TestSecurity(user = "brand-judy")
	void aNewUserStartsWithTheSampleLogo()
	{
		given().get("/api/brands").then().statusCode(200).body("[0].logoUpdatedAt", notNullValue());
		given().get("/api/brands/main/logo").then().statusCode(200).contentType("image/svg+xml");
	}

	@Test
	@TestSecurity(user = "brand-grace")
	void eachBrandHasItsOwnLogo()
	{
		byte[] png = Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==");
		create("trio", "Grace Notes");
		given().get("/api/brands/trio/logo").then().statusCode(404);
		given().contentType("image/png").body(png).put("/api/brands/trio/logo").then().statusCode(200).body("logoUpdatedAt", notNullValue());
		given().get("/api/brands/trio/logo").then().statusCode(200).contentType("image/png").header("Content-Security-Policy", containsString("sandbox"));
		given().get("/api/brands/main/logo").then().statusCode(200).contentType("image/svg+xml");
		given().contentType("application/pdf").body(png).put("/api/brands/trio/logo").then().statusCode(415);
		given().contentType("image/png").body(png).put("/api/brands/nobody/logo").then().statusCode(404);
		given().delete("/api/brands/trio/logo").then().statusCode(200).body("logoUpdatedAt", nullValue());
		given().get("/api/brands/trio/logo").then().statusCode(404);
		given().delete("/api/brands/trio").then().statusCode(204);
	}

	@Test
	@TestSecurity(user = "brand-heidi")
	void everyRecordHasABrandThatCanBeChanged()
	{
		given().get("/api/records/contacts").then().statusCode(200).body("brandId", everyItem(equalTo("main")));
		create("trio", "Heidi & the Hills");

		// Without one, a new record gets the default.
		putSign("{\"title\": \"Merch\", \"subtitle\": \"\"}").statusCode(200).body("brandId", equalTo("main"));
		putSign("{\"title\": \"Merch\", \"subtitle\": \"\", \"brandId\": \"trio\"}").statusCode(200).body("brandId", equalTo("trio"));
		// Left out of a change, it stays.
		putSign("{\"title\": \"Merch table\", \"subtitle\": \"\"}").statusCode(200).body("brandId", equalTo("trio"));
		putSign("{\"title\": \"Merch\", \"subtitle\": \"\", \"brandId\": \"nobody\"}").statusCode(400).body("message", containsString("nobody"));

		// Removing a brand hands its records to the default.
		given().delete("/api/brands/trio").then().statusCode(204);
		given().get("/api/records/signs").then().body("find { it.id == 'sig-brand' }.brandId", equalTo("main"));
		given().delete("/api/records/signs/sig-brand").then().statusCode(204);
	}

	@Test
	@TestSecurity(user = "brand-ivan")
	void theDefaultCanBeChangedButNotRemoved()
	{
		create("trio", "Ivan's Band");
		given().delete("/api/brands/main").then().statusCode(409).body("message", containsString("default"));

		given().put("/api/brands/trio/default").then().statusCode(200).body("default", equalTo(true));
		given().get("/api/brands").then().body("find { it.id == 'main' }.default", equalTo(false));
		putSign("{\"title\": \"New\", \"subtitle\": \"\"}").statusCode(200).body("brandId", equalTo("trio"));
		given().delete("/api/brands/trio").then().statusCode(409);

		// Restored samples get the default too.
		given().post("/api/records/recipes/reset").then().statusCode(200).body("brandId", everyItem(equalTo("trio")));

		given().put("/api/brands/nobody/default").then().statusCode(404);
		given().put("/api/brands/main/default").then().statusCode(200);
		given().delete("/api/brands/trio").then().statusCode(204);
		given().get("/api/records/recipes").then().body("brandId", everyItem(equalTo("main")));
	}

	@Test
	@Order(1)
	@TestSecurity(user = "brand-kim")
	void anotherAccountsBrandsStayInvisible()
	{
		create("kims-secret", "Kim");
		given().get("/api/brands").then().body("id", hasItem("kims-secret"));
	}

	@Test
	@Order(2)
	@TestSecurity(user = "brand-leo")
	void aRecordCannotUseAnotherAccountsBrand()
	{
		given().get("/api/brands").then().statusCode(200).body("id", not(hasItem("kims-secret")));
		putSign("{\"title\": \"x\", \"subtitle\": \"\", \"brandId\": \"kims-secret\"}").statusCode(400);
		given().get("/api/brands/kims-secret/logo").then().statusCode(404);
		given().delete("/api/brands/kims-secret").then().statusCode(404);
	}

	private static void create(String id, String name)
	{
		given().contentType(ContentType.JSON).body("{\"name\": \"" + name + "\", \"address\": {\"country\": \"DE\"}}").put("/api/brands/" + id).then()
			.statusCode(200)
			.body("name", equalTo(name))
			.body("default", equalTo(false));
	}

	private static ValidatableResponse putSign(String body)
	{
		return given().contentType(ContentType.JSON).body(body).put("/api/records/signs/sig-brand").then();
	}
}
