package com.citucss.POS.service;

import com.citucss.POS.entity.StoreSetting;
import com.citucss.POS.repository.StoreSettingRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class QrAccessService {

    private static final String QR_TOKEN_KEY = "menu_qr_token";
    private static final String DEFAULT_QR_TOKEN = "cafe-qr";

    private final StoreSettingRepository storeSettingRepository;

    public QrAccessService(StoreSettingRepository storeSettingRepository) {
        this.storeSettingRepository = storeSettingRepository;
    }

    @Transactional
    public String getToken() {
        return storeSettingRepository.findById(QR_TOKEN_KEY)
            .map(StoreSetting::getSettingValue)
            .orElseGet(() -> {
                StoreSetting created = new StoreSetting(QR_TOKEN_KEY, DEFAULT_QR_TOKEN);
                return storeSettingRepository.save(created).getSettingValue();
            });
    }

    public boolean verifyToken(String token) {
        if (token == null || token.isBlank()) {
            return false;
        }
        return getToken().equals(token.trim());
    }

    @Transactional
    public String regenerateToken() {
        String nextToken = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        StoreSetting setting = storeSettingRepository.findById(QR_TOKEN_KEY)
            .orElseGet(() -> new StoreSetting(QR_TOKEN_KEY, nextToken));
        setting.setSettingValue(nextToken);
        return storeSettingRepository.save(setting).getSettingValue();
    }
}
