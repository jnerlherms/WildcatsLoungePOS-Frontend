package com.citucss.POS.controller;

import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

@RestController
@RequestMapping("/api/stream")
public class SseController {

    private static final CopyOnWriteArrayList<SseEmitter> staffEmitters = new CopyOnWriteArrayList<>();
    private static final CopyOnWriteArrayList<SseEmitter> customerEmitters = new CopyOnWriteArrayList<>();

    @GetMapping(value = "/staff", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamStaff() {
        SseEmitter emitter = new SseEmitter(Long.MAX_VALUE);
        staffEmitters.add(emitter);

        emitter.onCompletion(() -> staffEmitters.remove(emitter));
        emitter.onTimeout(() -> staffEmitters.remove(emitter));
        emitter.onError((e) -> staffEmitters.remove(emitter));

        try {
            emitter.send(SseEmitter.event().name("connected").data("connected"));
        } catch (IOException e) {
            staffEmitters.remove(emitter);
        }

        return emitter;
    }

    @GetMapping(value = "/customer", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamCustomer() {
        SseEmitter emitter = new SseEmitter(Long.MAX_VALUE);
        customerEmitters.add(emitter);

        emitter.onCompletion(() -> customerEmitters.remove(emitter));
        emitter.onTimeout(() -> customerEmitters.remove(emitter));
        emitter.onError((e) -> customerEmitters.remove(emitter));

        try {
            emitter.send(SseEmitter.event().name("connected").data("connected"));
        } catch (IOException e) {
            customerEmitters.remove(emitter);
        }

        return emitter;
    }

    @Scheduled(fixedRate = 20000)
    public void sendHeartbeats() {
        synchronized (SseController.class) {
            sendHeartbeat(staffEmitters);
            sendHeartbeat(customerEmitters);
        }
    }

    private static void sendHeartbeat(List<SseEmitter> emitters) {
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().comment("keepalive"));
            } catch (Exception e) {
                emitters.remove(emitter);
            }
        }
    }

    public static synchronized void broadcast(String eventName, Object data) {
        Object payload = data == null ? "" : data;
        for (SseEmitter emitter : staffEmitters) {
            try {
                emitter.send(SseEmitter.event().name(eventName).data(payload));
            } catch (Exception e) {
                staffEmitters.remove(emitter);
            }
        }
        for (SseEmitter emitter : customerEmitters) {
            try {
                emitter.send(SseEmitter.event().name(eventName).data(payload));
            } catch (Exception e) {
                customerEmitters.remove(emitter);
            }
        }
    }
}
