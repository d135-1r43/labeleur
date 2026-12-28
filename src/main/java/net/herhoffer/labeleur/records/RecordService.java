package net.herhoffer.labeleur.records;

import java.time.Instant;
import java.util.List;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Validator;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.core.Response.Status;
import net.herhoffer.labeleur.account.CurrentUser;
import net.herhoffer.labeleur.account.ProfileRepository;
import net.herhoffer.labeleur.brand.BrandRepository;
import net.herhoffer.labeleur.seed.SeedData;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import static net.herhoffer.labeleur.ValidationErrors.problem;

@ApplicationScoped
public class RecordService
{

	private final RecordCollections collections;
	private final ObjectMapper mapper;
	private final Validator validator;
	private final SeedData seed;
	private final CurrentUser user;
	private final BrandRepository brands;
	private final ProfileRepository profiles;

	RecordService(RecordCollections collections, ObjectMapper mapper, Validator validator, SeedData seed, CurrentUser user, BrandRepository brands, ProfileRepository profiles)
	{
		this.user = user;
		this.brands = brands;
		this.profiles = profiles;
		this.collections = collections;
		this.mapper = mapper;
		this.validator = validator;
		this.seed = seed;
	}

	public List<? extends RecordEntity> list(String collection)
	{
		return collections.get(collection).listInOrder(user.ownerId());
	}

	/** The record, or {@code null} if the user has none with that id. */
	public RecordEntity find(String collection, String id)
	{
		return collections.get(collection).find(user.ownerId(), id);
	}

	/**
	 * Create or replace a record. The id in the path wins over one in the body.
	 */
	@Transactional
	public RecordEntity put(String collection, String id, ObjectNode body)
	{
		return put(collections.get(collection), id, body);
	}

	private <T extends RecordEntity> T put(RecordCollection<T> c, String id, ObjectNode body)
	{
		body.remove(List.of("id", "userId", "createdAt", "updatedAt"));
		T incoming = mapper.convertValue(body, c.type());
		incoming.userId = user.ownerId();
		incoming.id = id;
		T existing = c.find(incoming.userId, id);
		incoming.brandId = brandFor(incoming, existing);
		var violations = validator.validate(incoming);
		if (!violations.isEmpty()) throw new ConstraintViolationException(violations);
		Instant now = Instant.now();
		incoming.createdAt = existing != null ? existing.createdAt : now;
		incoming.updatedAt = now;
		return c.repository().getEntityManager().merge(incoming);
	}

	private String brandFor(RecordEntity incoming, RecordEntity existing)
	{
		String id = incoming.brandId;
		if (id == null || id.isBlank()) return existing != null ? existing.brandId : defaultBrand(incoming.userId);
		if (!brands.exists(incoming.userId, id)) throw problem(Status.BAD_REQUEST, "No brand identity " + id);
		return id;
	}

	private String defaultBrand(String owner)
	{
		return profiles.findById(owner).defaultBrandId;
	}

	@Transactional
	public void delete(String collection, String id)
	{
		if (!collections.get(collection).delete(user.ownerId(), id)) throw new NotFoundException();
	}

	/** Replace a collection with the sample records. */
	@Transactional
	public List<? extends RecordEntity> reset(String collection)
	{
		RecordCollection<?> c = collections.get(collection);
		String owner = user.ownerId();
		c.deleteAll(owner);
		c.repository().flush();
		seed.insert(c, owner, defaultBrand(owner));
		return c.listInOrder(owner);
	}
}
