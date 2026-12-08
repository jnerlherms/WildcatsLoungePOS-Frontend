package com.citucss.POS.service;

import com.citucss.POS.dto.StaffUserLoginRequest;
import com.citucss.POS.dto.StaffUserResponse;
import com.citucss.POS.entity.StaffUser;
import com.citucss.POS.repository.StaffUserRepository;
import jakarta.annotation.PostConstruct;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class StaffUserService {
    public static final String DEFAULT_PIN = "1234";
    private static final LocalTime OPENING_TIME = LocalTime.of(8, 0);
    private static final LocalTime CLOSING_TIME = LocalTime.of(19, 0);
    private static final String HASH_PREFIX = "PBKDF2$";
    private static final String HASH_ALGORITHM = "PBKDF2WithHmacSHA256";
    private static final int ITERATIONS = 120000;
    private static final int KEY_LENGTH = 256;
    private static final int SALT_BYTES = 16;

    private final StaffUserRepository staffUserRepository;
    private final JdbcTemplate jdbcTemplate;
    private final SecureRandom secureRandom = new SecureRandom();

    public StaffUserService(StaffUserRepository staffUserRepository, JdbcTemplate jdbcTemplate) {
        this.staffUserRepository = staffUserRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    public void preparePinStorage() {
    jdbcTemplate.execute("ALTER TABLE staff_users ALTER COLUMN role TYPE VARCHAR(255)");
    jdbcTemplate.execute("ALTER TABLE staff_users ALTER COLUMN role SET NOT NULL");
    jdbcTemplate.execute("ALTER TABLE staff_users ALTER COLUMN pin TYPE VARCHAR(255)");
    jdbcTemplate.execute("ALTER TABLE staff_users ALTER COLUMN pin SET NOT NULL");
    jdbcTemplate.execute("UPDATE staff_users SET active = true");
    mergeDuplicateUsers();
    migrateLegacyPins();
    addNameUniqueConstraint();
}

    @Transactional
    public void mergeDuplicateUsers() {
        Map<String, StaffUser> usersByName = new LinkedHashMap<>();
        List<StaffUser> duplicates = new ArrayList<>();

        for (StaffUser user : staffUserRepository.findAll()) {
            String key = String.valueOf(user.getName()).trim().toLowerCase(Locale.ROOT);
            StaffUser primary = usersByName.get(key);
            if (primary == null) {
                usersByName.put(key, user);
                continue;
            }
            addRoles(primary, user.getRole());
            if (isHashed(user.getPin()) && !isHashed(primary.getPin())) {
                primary.setPin(user.getPin());
            }
            duplicates.add(user);
        }

        duplicates.forEach(staffUserRepository::delete);
        usersByName.values().forEach(staffUserRepository::save);
    }

    @Transactional
    public void migrateLegacyPins() {
        for (StaffUser user : staffUserRepository.findAll()) {
            String stored = user.getPin();
            if (stored == null || isHashed(stored) || !stored.matches("\\d{4,8}")) {
                continue;
            }
            user.setPin(hashPin(stored));
            staffUserRepository.save(user);
        }
    }

    private void addNameUniqueConstraint() {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM pg_constraint c " +
                "JOIN pg_class t ON t.oid = c.conrelid " +
                "JOIN pg_namespace n ON n.oid = t.relnamespace " +
                "WHERE c.conname = 'uk_staff_users_name' " +
                "AND t.relname = 'staff_users' " +
                "AND n.nspname = current_schema()",
            Integer.class
        );
        if (count != null && count == 0) {
            jdbcTemplate.execute("ALTER TABLE staff_users ADD CONSTRAINT uk_staff_users_name UNIQUE (name)");
        }
    }

    @Transactional
    public StaffUserResponse login(StaffUserLoginRequest request) {
        String name = normalizeName(request != null ? request.getName() : null);
        String rawRole = request != null ? request.getRole() : null;
        String pin = normalizePin(request != null ? request.getPin() : null);

        // Cashier/Barista roles are capabilities, not access gates: identify
        // the staff by name and PIN. Manager access stays restricted.
        String requestedRole = rawRole != null && !rawRole.trim().isEmpty()
            ? normalizeRole(rawRole)
            : null;
        StaffUser user = staffUserRepository.findByNameIgnoreCase(name).orElse(null);
        if (user == null) {
            if (requestedRole == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid staff name or PIN.");
            }
            user = createDefaultUser(name, requestedRole);
        }
        if (!user.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This user account has been deactivated.");
        }
        if ("ADMIN".equals(requestedRole) && !hasRole(user, "ADMIN")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Role is not assigned to this staff.");
        }
        if ("MANAGER".equals(requestedRole) && !hasRole(user, "MANAGER") && !hasRole(user, "ADMIN")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Role is not assigned to this staff.");
        }
        if (!pinMatches(pin, user)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid PIN.");
        }
        if (requestedRole != null) {
            ensureRole(user, requestedRole);
        }

        LocalTime now = LocalTime.now();
        if (!hasRole(user, "MANAGER") && !hasRole(user, "ADMIN")
            && (now.isBefore(OPENING_TIME) || !now.isBefore(CLOSING_TIME))) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Cafe is open from 8:00 AM to 7:00 PM."
            );
        }
        return toResponse(user);
    }

    @Transactional
    public StaffUser getOrCreateForRoster(String name) {
        String normalizedName = normalizeName(name);
        return staffUserRepository.findByNameIgnoreCase(normalizedName)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff name '" + name + "' does not exist on the database. Please create the user first."));
    }

    @Transactional
    public void verifyPin(String name, String pin) {
        String normalizedName = normalizeName(name);
        String normalizedPin = normalizePin(pin);
        StaffUser user = staffUserRepository.findByNameIgnoreCase(normalizedName)
            .orElseGet(() -> createDefaultUser(normalizedName, "STAFF"));
        if (!pinMatches(normalizedPin, user)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid PIN.");
        }
    }

    private StaffUser createDefaultUser(String name, String role) {
        StaffUser user = new StaffUser();
        user.setName(name);
        user.setRole(role);
        user.setPin(hashPin(DEFAULT_PIN));
        return staffUserRepository.save(user);
    }

    public List<StaffUserResponse> getAllUsers() {
        return staffUserRepository.findAll().stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional
    public StaffUserResponse createUser(String name, String role, String pin) {
        String normalizedName = normalizeName(name);
        String normalizedRole = normalizeRole(role);
        String normalizedPin = normalizePin(pin);

        if (staffUserRepository.findByNameIgnoreCase(normalizedName).isPresent()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff user with this name already exists.");
        }

        StaffUser user = new StaffUser();
        user.setName(normalizedName);
        user.setRole(normalizedRole);
        user.setPin(hashPin(normalizedPin));
        return toResponse(staffUserRepository.save(user));
    }

    @Transactional
    public StaffUserResponse changePin(String name, String oldPin, String newPin) {
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not authenticated.");
        }
        StaffUser user = staffUserRepository.findByNameIgnoreCase(name.trim())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Staff user not found."));
        if (!pinMatches(normalizePin(oldPin), user)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Current PIN is incorrect.");
        }
        String normalizedNew = normalizePin(newPin);
        if (normalizedNew == null || !normalizedNew.matches("\\d{4,8}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New PIN must be 4 to 8 digits.");
        }
        user.setPin(hashPin(normalizedNew));
        return toResponse(staffUserRepository.save(user));
    }

    @Transactional
    public StaffUserResponse updateUser(Long id, String name, String role, String pin) {
        StaffUser user = staffUserRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));

        String normalizedName = normalizeName(name);
        String normalizedRole = normalizeRole(role);

        StaffUser existing = staffUserRepository.findByNameIgnoreCase(normalizedName).orElse(null);
        if (existing != null && !existing.getId().equals(id)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Another user with this name already exists.");
        }

        user.setName(normalizedName);
        user.setRole(normalizedRole);
        if (pin != null && !pin.trim().isEmpty()) {
            user.setPin(hashPin(normalizePin(pin)));
        }
        return toResponse(staffUserRepository.save(user));
    }

    @Transactional
    public StaffUserResponse toggleActive(Long id, boolean active) {
        StaffUser user = staffUserRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));
        user.setActive(active);
        return toResponse(staffUserRepository.save(user));
    }

    @Transactional
    public void deleteUser(Long id) {
        if (!staffUserRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found.");
        }
        staffUserRepository.deleteById(id);
    }

    private void ensureRole(StaffUser user, String role) {
        String before = user.getRole();
        addRoles(user, role);
        if (before == null || !before.equals(user.getRole())) {
            staffUserRepository.save(user);
        }
    }

    private void addRoles(StaffUser user, String roles) {
        Set<String> merged = new LinkedHashSet<>(splitRoles(user.getRole()));
        merged.addAll(splitRoles(roles));
        user.setRole(String.join(",", merged));
    }

    private List<String> splitRoles(String roles) {
        if (roles == null || roles.trim().isEmpty()) {
            return List.of();
        }
        return Arrays.stream(roles.split(","))
            .map(role -> role.trim().toUpperCase(Locale.ROOT))
            .filter(role -> !role.isEmpty())
            .toList();
    }

    private boolean hasRole(StaffUser user, String role) {
        return splitRoles(user.getRole()).contains(role.trim().toUpperCase(Locale.ROOT));
    }

    private String normalizeName(String name) {
        if (name == null || name.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Name is required.");
        }
        return name.trim();
    }

    private String normalizeRole(String role) {
        if (role == null || role.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role is required.");
        }
        String normalized = role.trim().toUpperCase(Locale.ROOT);
        if (!"CASHIER".equals(normalized) && !"BARISTA".equals(normalized) && !"MANAGER".equals(normalized) && !"ADMIN".equals(normalized) && !"STAFF".equals(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid role.");
        }
        return normalized;
    }

    private String normalizePin(String pin) {
        if (pin == null || !pin.trim().matches("\\d{4,8}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PIN must be 4 to 8 digits.");
        }
        return pin.trim();
    }

    private boolean pinMatches(String rawPin, StaffUser user) {
        String stored = user.getPin();
        if (stored == null) {
            return false;
        }
        if (!isHashed(stored)) {
            if (!stored.equals(rawPin)) {
                return false;
            }
            user.setPin(hashPin(rawPin));
            staffUserRepository.save(user);
            return true;
        }
        return verifyHash(rawPin, stored);
    }

    private boolean isHashed(String stored) {
        return stored != null && stored.startsWith(HASH_PREFIX);
    }

    private String hashPin(String pin) {
        byte[] salt = new byte[SALT_BYTES];
        secureRandom.nextBytes(salt);
        try {
            byte[] hash = deriveKey(pin, salt, ITERATIONS, KEY_LENGTH);
            return HASH_PREFIX + ITERATIONS + "$" + encode(salt) + "$" + encode(hash);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Unable to hash PIN.", e);
        }
    }

    private boolean verifyHash(String rawPin, String stored) {
        String[] parts = stored.split("\\$");
        if (parts.length != 4) {
            return false;
        }
        try {
            int iterations = Integer.parseInt(parts[1]);
            byte[] salt = Base64.getDecoder().decode(parts[2]);
            byte[] expected = Base64.getDecoder().decode(parts[3]);
            byte[] actual = deriveKey(rawPin, salt, iterations, expected.length * 8);
            return MessageDigest.isEqual(expected, actual);
        } catch (IllegalArgumentException | GeneralSecurityException e) {
            return false;
        }
    }

    private byte[] deriveKey(String pin, byte[] salt, int iterations, int keyLength)
            throws GeneralSecurityException {
        PBEKeySpec spec = new PBEKeySpec(
            pin.toCharArray(),
            salt,
            iterations,
            keyLength
        );
        try {
            return SecretKeyFactory.getInstance(HASH_ALGORITHM)
                .generateSecret(spec)
                .getEncoded();
        } finally {
            spec.clearPassword();
        }
    }

    private String encode(byte[] value) {
        return Base64.getEncoder().encodeToString(value);
    }

    private StaffUserResponse toResponse(StaffUser user) {
        return new StaffUserResponse(user.getId(), user.getName(), user.getRole(), user.isActive());
    }
}
