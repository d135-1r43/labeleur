package net.herhoffer.labeleur.account;

import java.util.ArrayList;
import java.util.List;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** What Labeleur keeps about an account besides its records and settings. */
@Entity
public class Profile extends PanacheEntityBase
{
	@Id
	public String userId;

	/** The brand identity new records get. */
	public String defaultBrandId;

	/** The collections this user has had the samples for. */
	@JdbcTypeCode(SqlTypes.JSON)
	public List<String> seeded = new ArrayList<>();
}
